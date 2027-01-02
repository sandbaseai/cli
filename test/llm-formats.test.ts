import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, rm, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parse as toml } from "smol-toml";
import { parse as yaml } from "yaml";
import { formatTargets } from "../src/llm/formats.js";
import { configure } from "../src/llm/state.js";
import { BASE } from "../src/llm/types.js";

const find = (id: string) => formatTargets.find(t => t.id === id)!;
const model = "openai/example";
const env = { HOME: tmpdir(), SANDBASE_API_KEY: "placeholder" };

for (const client of formatTargets) {
  test(`${client.id}: clean, repeat, switch, undo in an isolated home`, async t => {
    const home = await mkdtemp(join(tmpdir(), "llm-format-"));
    t.after(() => rm(home, { recursive: true, force: true }));
    const settings = { ...env, HOME: home };
    const initial = { model, makeDefault: !!client.defaultOnly };
    const files = await configure(client, settings, initial, false);
    assert.ok(files.length > 0);
    const text = (await Promise.all(files.map(f => readFile(f, "utf8")))).join("\n");
    assert.ok(text.includes(model));
    assert.equal(text.includes(env.SANDBASE_API_KEY), ["miniagent", "aider", "cline"].includes(client.id));
    assert.deepEqual(await configure(client, settings, initial, false), []);
    const next = { model: "vendor/second", makeDefault: true };
    await configure(client, settings, next, false);
    const updated = client.plan(next.model, next.makeDefault, settings);
    const result = (await Promise.all(updated.map(f => readFile(f.path, "utf8")))).join("\n");
    assert.ok(result.includes(next.model));
    assert.ok(!result.includes(model));
    await configure(client, settings, undefined, false);
    for (const file of client.paths(settings)) await assert.rejects(readFile(file), { code: "ENOENT" });
  });
}

test("Codex preserves comments, unrelated sections and edited settings", () => {
  const client = find("codex");
  const file = client.plan(model, true, { ...env, CODEX_HOME: env.HOME })[0]!;
  assert.equal(file.path, join(env.HOME, "config.toml"));
  const original = '# retained\nmodel = "original" # inline\nmodel_provider = "other"\n[model_providers.other]\nname="Old"\n';
  const installed = file.apply(original);
  assert.ok(installed.includes("# inline"));
  assert.equal(toml(installed).model, model);
  assert.equal(file.apply(installed), installed);
  const added = '\n[features]\nexample = true\n';
  assert.deepEqual(toml(file.revert(original, installed, installed + added)!), toml(original + added));
  assert.throws(() => file.revert(original, installed, installed.replace(model, "modified")));
  assert.throws(() => file.apply('[model_providers.sandbase]\nname="Other"'));
  assert.throws(() => file.apply('model = "broken'));
  assert.ok(client.plan(model, false, env)[0]!.path.endsWith("sandbase.config.toml"));
  const session = client.launch!(model, env);
  assert.equal(session.args.at(-1), model);
  assert.ok(!JSON.stringify(session).includes(env.SANDBASE_API_KEY));
});

test("DSH detects settings-file and additive row variants by installed module", async t => {
  const home = await mkdtemp(join(tmpdir(), "dsh-fixture-"));
  t.after(() => rm(home, { recursive: true, force: true }));
  const settings = { ...env, HOME: home, DSH_HOME: home, PATH: join(home, "lib") };
  await mkdir(settings.PATH);
  await writeFile(join(settings.PATH, process.platform === "win32" ? "dsh.exe" : "dsh"), "", { mode: 0o755 });
  const modules = join(home, "node_modules", "@deepseek-ai");
  const client = find("dsh");
  const generic = client.plan(model, true, settings)[0]!;
  assert.equal(generic.path, join(home, "cordis.patch.yml"));
  assert.equal(yaml(generic.apply(undefined))[0].config.providers.sandbase.models[0].id, model);
  await mkdir(join(modules, "dsh-settings-file"), { recursive: true });
  await writeFile(join(modules, "dsh-settings-file", "package.json"), "{}");
  const legacy = client.plan(model, true, settings)[0]!;
  assert.equal(legacy.path, join(home, "settings.yaml"));
  const source = "llm-pi-ai:\n  providers:\n    other: {}\n";
  const installed = legacy.apply(source);
  assert.deepEqual(yaml(installed)["llm-pi-ai"].providers.other, {});
  assert.deepEqual(yaml(legacy.revert(source, installed, installed + "other: true\n")!), yaml(source + "other: true\n"));
  assert.throws(() => legacy.apply("llm-pi-ai: { providers: { sandbase: {} } }"));
  await mkdir(join(modules, "dsh-llm-pi-ai", "lib"), { recursive: true });
  await writeFile(join(modules, "dsh-llm-pi-ai", "lib", "provider-row.js"), "");
  const latest = client.plan(model, false, settings)[0]!;
  const rows = "- id: unrelated\n";
  const patched = latest.apply(rows);
  assert.equal(yaml(patched)[1].insert[0].config.provider, "sandbase");
  assert.equal(latest.revert(rows, patched, patched + "# user\n"), rows + "# user\n");
  assert.throws(() => latest.revert(rows, patched, patched.replace(model, "manual")));
});

test("Hermes and Continue retain unrelated list items and comments across undo", () => {
  for (const [id, list] of [["hermes", "custom_providers"], ["continue", "models"]] as const) {
    const file = find(id).plan(model, true, env)[0]!;
    const source = "# Keep this\n" + list + ":\n  - name: First\n";
    const installed = file.apply(source);
    const entries = yaml(installed)[list];
    assert.equal(entries.length, 2);
    const changed = installed.replace("First", "Second");
    const restored = file.revert(source, installed, changed)!;
    assert.ok(restored.includes("# Keep this"));
    assert.deepEqual(yaml(restored), { [list]: [{ name: "Second" }] });
    assert.throws(() => file.apply(list + ": invalid"));
    assert.throws(() => file.revert(source, installed, installed.replace(model, "edited")));
  }
});

test("Cline version 1 and Goose avoid conflicting provider slots", () => {
  const cline = find("cline").plan(model, true, env)[0]!;
  const cfg = JSON.parse(cline.apply(undefined));
  assert.equal(cfg.lastUsedProvider, "openai-compatible");
  assert.deepEqual(cfg.providers[cfg.lastUsedProvider].settings, {
    apiKey: env.SANDBASE_API_KEY, provider: "openai-compatible", baseUrl: BASE + "/v1", model,
  });
  assert.throws(() => cline.apply('{"version":2}'));
  assert.throws(() => cline.apply('{"providers":{"openai-compatible":{"settings":{"baseUrl":"other"}}}}'));
  const goose = find("goose").plan(model, false, env)[0]!;
  assert.throws(() => goose.apply('{"name":"different"}'));
  assert.equal(JSON.parse(goose.apply(undefined)).api_key_env, "SANDBASE_API_KEY");
});

test("Mini-Agent and Aider use their distinct model conventions and reject malformed YAML", () => {
  for (const id of ["miniagent", "aider"]) {
    const file = find(id).plan(model, true, env)[0]!;
    const source = 'model: other\n';
    const installed = file.apply(source);
    assert.equal(yaml(installed).model, id === "aider" ? "openai/" + model : model);
    assert.deepEqual(yaml(file.revert(source, installed, installed + "extra: yes\n")!), {model: "other", extra: "yes"});
    assert.throws(() => file.apply("model: ["));
    assert.throws(() => file.revert(source, installed, installed.replace(model, "edited")));
  }
});

test("Hermes avoids overlapping endpoint credentials and restores the user's overrides", () => {
  const plan = find("hermes").plan(model, true, env)[0]!;
  const source = "model:\n  provider: private\n  base_url: https://private.invalid\n  key_env: OTHER_KEY\n";
  const applied = plan.apply(source);
  assert.deepEqual(yaml(applied).model, { default: model, provider: "sandbase" });
  const restored = plan.revert(source, applied, applied + "comment: test\n")!;
  assert.deepEqual(yaml(restored).model, yaml(source).model);
  assert.throws(() => plan.apply("providers: {sandbase: {name: private}}"));
});
