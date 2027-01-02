import test from "node:test";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { configure } from "../src/llm/state.js";
import assert from "node:assert/strict";
import { parse } from "jsonc-parser";
import { jsonTargets } from "../src/llm/json.js";
import { BASE } from "../src/llm/types.js";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";
import { randomUUID } from "node:crypto";

const env = { HOME: join(tmpdir(), randomUUID()), SANDBASE_API_KEY: randomUUID() };
const get = (id: string) => jsonTargets.find(t => t.id === id)!;
const model = "deepseek/deepseek-v4.1-flash:free";
const plan = (id: string, activate = true) => get(id).plan(model, activate, env)[0]!;

for (const target of jsonTargets) {
  test(target.id + " applies and removes only its own settings", () => {
    const file = plan(target.id);
    const prior = '{\n  // my editor\n  "theme": "dark"\n}\n';
    const applied = file.apply(prior);
    assert.ok(applied.includes("// my editor"));
    assert.ok(!applied.includes(env.SANDBASE_API_KEY));
    assert.equal(file.apply(applied), applied);
    assert.equal(file.revert(prior, applied, applied), prior);
    assert.deepEqual(parse(file.revert(prior, applied, applied.replace('"dark"', '"light"'))!), { theme: "light" });
    const clean = file.apply(undefined);
    assert.equal(file.revert(undefined, clean, clean), undefined);
    assert.throws(() => file.apply("[]"));
    assert.throws(() => file.apply('{"model":"a","model":"b"}'));
    assert.throws(() => file.apply("{ broken"));
  });
}

test("OpenCode, Kilo and OpenClaw preserve defaults, detect conflicts and protect nested changes", () => {
  for (const id of ["opencode", "kilo"]) {
    const file = plan(id, false);
    const config = file.apply('{"model":"local","provider":{"local":{}}}');
    assert.equal(parse(config).model, "local");
    assert.ok(parse(config).provider.sandbase.models[model]);
    assert.equal(parse(config).provider.sandbase.options.apiKey, "{env:SANDBASE_API_KEY}");
    assert.equal(parse(config).provider.sandbase.options.baseURL, BASE + "/v1");
    assert.throws(() => file.apply('{"provider":{"sandbase":{"custom":true}}}'));
    assert.throws(() => file.apply('{"provider":"custom"}'));
    assert.throws(() => file.revert(undefined, config, config.replace("SandBase", "Custom")));
  }
  const file = plan("openclaw");
  const prior = "{agents:{defaults:{model:'local',models:{local:{}}}}}";
  const applied = file.apply(prior);
  const parsed = JSON.parse(applied);
  assert.equal(parsed.agents.defaults.model, "sandbase/" + model);
  assert.deepEqual(parsed.agents.defaults.models["sandbase/" + model], {});
  parsed.agents.added = "my setting";
  parsed.models.mode = "merge";
  const result = parse(file.revert(prior, applied, JSON.stringify(parsed))!);
  assert.deepEqual(result.models, { mode: "merge" });
  assert.deepEqual(result.agents, { defaults: { model: "local", models: { local: {} } }, added: "my setting" });
});

test("Droid preserves entries touched after setup", () => {
  const file = plan("droid");
  const input = '{"customModels":[{"model":"local"}]}';
  const applied = file.apply(input);
  const doc = JSON.parse(applied);
  doc.customModels.unshift({ model: "before" });
  doc.customModels.push({ model: "after" });
  assert.equal(doc.sessionDefaultSettings.model, "custom:" + model);
  assert.deepEqual(parse(file.revert(input, applied, JSON.stringify(doc))!).customModels,
    [{ model: "before" }, { model: "local" }, { model: "after" }]);
  assert.throws(() => file.apply(JSON.stringify({ customModels: [{ model }] })));
});

test("Qwen and Crush retain existing model choices unless activated", () => {
  for (const id of ["qwen", "crush"]) {
    const data = parse(plan(id, false).apply(undefined));
    assert.ok(!data.models && !data.model);
  }
  const qwen = parse(plan("qwen").apply('{"model":{"baseUrl":"https://example.com/v1"}}'));
  assert.equal(qwen.model.baseUrl, BASE + "/v1");
  assert.equal(qwen.modelProviders.sandbase[0].envKey, "SANDBASE_API_KEY");
  assert.equal(qwen.model.name, model);
  const crush = parse(plan("crush").apply(undefined));
  assert.equal(crush.models.large.provider, "sandbase");
  assert.equal(crush.models.small.model, model);
});

test("one-session launches use credentials via env and the correct protocol base", () => {
  for (const id of ["claude", "opencode", "gemini", "antigravity"]) {
    const launch = get(id).launch!("google/gemini-3-flash", env);
    assert.ok(!launch.args.join("").includes(env.SANDBASE_API_KEY));
    if (id === "claude") {
      assert.equal(launch.env.ANTHROPIC_BASE_URL, BASE);
      assert.equal(launch.env.ANTHROPIC_API_KEY, undefined);
      assert.throws(() => plan(id).apply('{"env":{"ANTHROPIC_AUTH_TOKEN":"dummy"}}'));
    } else if (id === "opencode") {
      assert.ok(launch.env.OPENCODE_CONFIG_CONTENT?.includes("openai-compatible"));
    } else {
      assert.equal(launch.env.GOOGLE_GEMINI_BASE_URL, BASE);
      if (id === "gemini") assert.equal(launch.args[1], "gemini-3-flash");
    }
  }
  assert.equal(get("opencode").paths({ ...env, OPENCODE_CONFIG: "/custom/path" })[0], "/custom/path");
  assert.equal(get("claude").paths({ ...env, CLAUDE_CONFIG_DIR: env.HOME })[0], join(env.HOME, "settings.json"));
});

test("Gemini writes a separate credentials file without clobbering existing credentials", () => {
  const [settings, vars] = get("gemini").plan("google/gemini-3-flash", true, env);
  assert.equal(parse(settings!.apply(undefined)).model.name, "gemini-3-flash");
  const prior = "OTHER=keep\n";
  const applied = vars!.apply(prior);
  assert.equal(vars!.apply(applied), applied);
  assert.ok(applied.includes("GOOGLE_GEMINI_BASE_URL=" + BASE));
  assert.equal(vars!.revert(prior, applied, applied + "USER=added\n"), prior + "USER=added\n");
  assert.throws(() => vars!.apply("export GEMINI_API_KEY=existing\n"));
});

test("JSON5 duplicate fields are rejected before modifying OpenClaw or Kilo", async t => {
  const HOME = await mkdtemp(join(tmpdir(), "llm-json5-"));
  t.after(() => rm(HOME, { recursive: true, force: true }));
  for (const id of ["kilo", "openclaw"]) {
    const client = get(id);
    const file = client.paths({ HOME })[0]!;
    await mkdir(dirname(file), { recursive: true });
    for (const raw of ["{x:1,x:2}", "{opts:[{x:'a', '\\u0078':2}]}", "{'x': {}, /* x:y */ x: {q:4}}"]) {
      await writeFile(file, raw);
      await assert.rejects(configure(client, { HOME }, { model, makeDefault: true }, false), /JSON5/);
      assert.equal(await readFile(file, "utf8"), raw);
    }
    const valid = "{url:'https://example.org:8080', /* x:y */ label:'a\\':x', // x:y\n flags:[{x:1},{x:2}]}";
    assert.equal(JSON.parse(plan(id).apply(valid)).label, "a':x");
  }
});

test("Antigravity selects the custom Gemini model by label and launches by provider ID", () => {
  const agy = get("antigravity");
  const model = "google/gemini-3-flash";
  const config = agy.plan(model, true, env)[0]!;
  const original = '{"customModelsConfig":{"customModels":{"local":{"label":"local"}}}}';
  const active = JSON.parse(config.apply(original));
  assert.equal(active.modelProvider, "gemini");
  assert.equal(active.model, "SandBase gemini-3-flash");
  assert.equal(active.customModelsConfig.customModels.sandbase.label, active.model);
  assert.equal(active.customModelsConfig.customModels.sandbase.modelName, "gemini-api://models/gemini-3-flash");
  assert.equal(active.customModelsConfig.customModels.local.label, "local");
  assert.deepEqual(agy.launch!(model, env).args, ["--model", "sandbase"]);
});
