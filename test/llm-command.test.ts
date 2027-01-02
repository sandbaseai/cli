import test, { type TestContext } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, readdir, rm, mkdir, writeFile, stat, symlink } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import { targets } from "../src/llm/command.js";
import { configure, status } from "../src/llm/state.js";
import { launch } from "../src/llm/launch.js";
import { detect } from "../src/llm/detect.js";
import type { Env } from "../src/llm/types.js";

const agent = (id: string) => targets.find(t => t.id === id)!;
const models = { chat: "deepseek/deepseek-v4.1-flash-1214", messages: "anthropic/claude-sonnet-5", gemini: "google/gemini-3.5-flash-lite", responses: "openai/gpt-5.4-mini" };
async function fixture(t: TestContext) {
  const home = await mkdtemp(join(tmpdir(), "sandbase-llm-test-"));
  t.after(() => rm(home, { recursive: true, force: true }));
  const env: Env = { HOME: home, PATH: home, SANDBASE_API_KEY: "fixture-not-secret" };
  return { home, env };
}

test("offline discovery and CLI previews never require a key or write user files", async t => {
  const { home } = await fixture(t);
  const run = (...args: string[]) => spawnSync(process.execPath, ["dist/cli.js", "llm", ...args], {
    encoding: "utf8", env: { HOME: home, PATH: home },
  });
  const rows = JSON.parse(run("list", "--json").stdout);
  assert.equal(rows.length, 17);
  assert.equal(new Set(targets.map(c => c.id)).size, 17);
  for (const client of targets) {
    const r = run(client.id, "--dry-run");
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /Dry run/);
  }
  for (const args of [["codex","--test","--dry-run"],["llm","--undo","--once"],["list","--yes"],
    ["opencode","--model","bad;id","--dry-run"],["claude","--unknown"],["codex","--model","openai/gpt-5","--yes"]]) {
    assert.notEqual(run(...args).status, 0);
  }
  assert.deepEqual(await readdir(home), []);
});

test("discovery distinguishes CLI and config-only installations without executing", async t => {
  const { env, home } = await fixture(t);
  const c = agent("opencode");
  env.OPENCODE_CONFIG = join(home, "custom.jsonc");
  await writeFile(env.OPENCODE_CONFIG, "{}");
  assert.equal((await detect(c, env)).status, "config found");
  await writeFile(join(home, c.command), "#!/bin/sh\ntouch " + join(home, "ran"), { mode: 0o700 });
  assert.equal((await detect(c, env)).status, "installed");
  assert.ok(!(await readdir(home)).includes("ran"));
});

for (const client of targets) test(client.id + ": offline setup, repeat and undo without a live key", async t => {
  const { env, home } = await fixture(t);
  const spec = { model: models[client.protocol], makeDefault: true };
  const paths = await configure(client, env, spec, false);
  assert.ok(paths.length);
  for (const path of paths) assert.equal((await stat(path)).mode & 0o777, 0o600);
  const history = await readFile(join(home, ".sandbase/llm", client.id + ".json"), "utf8");
  assert.ok(!history.includes(env.SANDBASE_API_KEY!));
  assert.deepEqual(await configure(client, env, spec, false), []);
  assert.ok(await status(client, env));
  await assert.rejects(configure(client, env, { ...spec, makeDefault: false }, false), /already the default/);
  delete env.SANDBASE_API_KEY;
  await configure(client, env, undefined, false);
  for (const p of paths) await assert.rejects(stat(p), { code: "ENOENT" });
  assert.equal(await status(client, env), undefined);
});

test("preserve unrelated settings during switch, fail closed on owned field edits and symlinks", async t => {
  const { env, home } = await fixture(t);
  const c = agent("opencode");
  const file = join(home, "custom.json");
  env.OPENCODE_CONFIG = file;
  await writeFile(file, '{"theme":"light","model":"other"}');
  const spec = { model: models.chat, makeDefault: true };
  await configure(c, env, spec, false);
  const first = await readFile(file, "utf8");
  await writeFile(file, first.replace("light", "dark"));
  await configure(c, env, { ...spec, model: "vendor/other" }, false);
  const second = await readFile(file, "utf8");
  await writeFile(file, second.replace("sandbase/vendor/other", "changed"));
  await assert.rejects(configure(c, env, undefined, false));
  await writeFile(file, second);
  await configure(c, env, undefined, false);
  assert.deepEqual(JSON.parse(await readFile(file, "utf8")), { theme: "dark", model: "other" });
  env.OPENCODE_CONFIG = join(home, "linked");
  await symlink(file, env.OPENCODE_CONFIG);
  await assert.rejects(configure(c, env, spec, false));
});

test("one-session launch never passes the key on argv, forwards exit status and cleans up", async t => {
  const { home, env } = await fixture(t);
  const dir = join(home, "bin");
  await mkdir(dir);
  env.PATH = dir;
  for (const target of targets) {
    await writeFile(join(dir, target.command), '#!/bin/sh\ncase "$*" in *fixture-not-secret*) exit 99;; esac\nprintf "%s" "$HOME" > "' + home + '/observed"\nexit 7\n', { mode: 0o700 });
    assert.equal(await launch(target, models[target.protocol], env), 7);
    const sessionHome = await readFile(join(home, "observed"), "utf8");
    if (!target.launch || target.isolatedLaunch) {
      assert.notEqual(sessionHome, home);
      await assert.rejects(stat(sessionHome), { code: "ENOENT" });
    }
  }
  assert.deepEqual((await readdir(home)).sort(), ["bin","observed"]);
});

test("credential-bearing edits require a matching key and preserve unrelated changes", async t => {
  const { env } = await fixture(t);
  const c = agent("aider");
  const [file] = await configure(c, env, { model: models.chat, makeDefault: true }, false);
  const updated = (await readFile(file!, "utf8")) + "dark-mode: true\n";
  await writeFile(file!, updated);
  await assert.rejects(configure(c, { ...env, SANDBASE_API_KEY: "other" }, undefined, false));
  assert.equal(await readFile(file!, "utf8"), updated);
  await configure(c, env, undefined, false);
  assert.equal((await readFile(file!, "utf8")).trim(), "dark-mode: true");
});

test("later write failure rolls back both first file and transaction state", async t => {
  const { env, home } = await fixture(t);
  const first = join(home, "first.json");
  // Name fits NAME_MAX, but the private atomic-write suffix exceeds it.
  const paths = [first, join(home, "b".repeat(250))];
  const target = { ...agent("gemini"), paths: () => paths };
  await writeFile(first, "{}");
  await assert.rejects(configure(target, env, { model: models.gemini, makeDefault: true }, false));
  assert.equal(await readFile(first, "utf8"), "{}");
  assert.equal(await status(target, env), undefined);
});

test("npm exec users can copy the undo example without installing globally", async t => {
  const { env } = await fixture(t);
  const result = spawnSync(process.execPath, ["dist/cli.js", "llm", "--help"], {
    encoding: "utf8", env: { ...env, npm_command: "exec" },
  });
  assert.equal(result.status, 0);
  const runner = process.platform === "win32" ? "npx.cmd" : "npx";
  assert.ok(result.stdout.includes(runner + " -y @sandbaseai/cli@latest llm claude --undo"));
});

test("a billable test requires one named agent before discovery or requests", async t => {
  const { home, env } = await fixture(t);
  const result = spawnSync(process.execPath, ["dist/cli.js", "llm", "--test", "--model", "openai/gpt-5.4-mini"], {
    encoding: "utf8", env,
  });
  assert.equal(result.status, 2);
  assert.match(result.stderr, /one billable request.*one agent/);
  assert.deepEqual(await readdir(home), []);
});

test("Claude previews report the same conflicting shell credentials as persistent setup", async t => {
  const { home, env } = await fixture(t);
  for (const name of ["ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN"]) {
    const result = spawnSync(process.execPath, ["dist/cli.js", "llm", "claude", "--default", "--dry-run"], {
      encoding: "utf8", env: { ...env, [name]: "fixture-conflict" },
    });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /Unset ANTHROPIC_AUTH_TOKEN/);
    assert.ok(!result.stderr.includes("fixture-conflict"));
  }
  assert.deepEqual(await readdir(home), []);
});

test("unattended setup never infers a provider change from --yes alone", async t => {
  const { home, env } = await fixture(t);
  for (const [id, model, flag] of [["claude", models.messages, "--yes"], ["codex", models.responses, "-y"]] as const) {
    const result = spawnSync(process.execPath, ["dist/cli.js", "llm", id, "--model", model, flag], {
      encoding: "utf8", env: { HOME: home, PATH: env.PATH },
    });
    assert.equal(result.status, 2);
    assert.match(result.stderr, /--add.*--default.*--undo.*--dry-run/);
    assert.equal(result.stdout, "");
  }
  assert.deepEqual(await readdir(home), []);
});
