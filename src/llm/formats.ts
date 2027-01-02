import { join } from "node:path";
import { BASE, type Env, type Target } from "./types.js";
import { jsonFile, lookup, type Change } from "./json-file.js";
import { yamlPlan } from "./formats-yaml.js";
import { codex } from "./formats-codex.js";
import { dsh } from "./formats-dsh.js";

const endpoint = BASE + "/v1";
const keyEnv = "SANDBASE_API_KEY";
const plaintext = "This client stores your API key in its private configuration file.";
function key(env: Env) {
  if (!env.SANDBASE_API_KEY) throw new Error("Set SANDBASE_API_KEY before configuring this client.");
  return env.SANDBASE_API_KEY;
}

const hermes: Target = {
  id: "hermes", name: "Hermes", command: "hermes", protocol: "chat",
  paths: env => [join(env.HERMES_HOME || join(env.HOME!, ".hermes"), "config.yaml")],
  plan(model, makeDefault, env) {
    return [yamlPlan(this.paths(env)[0]!, {
      // Hermes also reads endpoint overrides from model, ahead of named providers.
      // Leaving an old credential or base URL here can route to the wrong gateway.
      conflict: "providers.sandbase",
      fields: makeDefault ? {
        "model.default": model, "model.provider": "sandbase",
        "model.api_key": undefined, "model.key_env": undefined, "model.api_key_env": undefined,
        "model.api": undefined, "model.base_url": undefined, "model.api_mode": undefined,
      } : {},
      entry: {
        list: "custom_providers", matches: item => item.name === "sandbase",
        item: { name: "sandbase", base_url: endpoint, key_env: keyEnv, api_mode: "chat_completions", model },
      },
    })];
  },
};

const mini: Target = {
  id: "miniagent", name: "MiniMax Mini-Agent", command: "mini-agent", protocol: "chat",
  note: plaintext, defaultOnly: true,
  paths: env => [join(env.HOME!, ".mini-agent", "config", "config.yaml")],
  plan(model, _makeDefault, env) {
    return [yamlPlan(this.paths(env)[0]!, {
      fields: { provider: "openai", api_base: endpoint, api_key: key(env), model },
    })];
  },
};

const aider: Target = {
  id: "aider", name: "Aider", command: "aider", protocol: "chat",
  note: plaintext, defaultOnly: true,
  paths: env => [join(env.HOME!, ".aider.conf.yml")],
  plan(model, _makeDefault, env) {
    // LiteLLM removes its provider prefix before sending the model ID.
    return [yamlPlan(this.paths(env)[0]!, {
      fields: { "openai-api-base": endpoint, "openai-api-key": key(env), model: "openai/" + model },
    })];
  },
  launch(model, env) {
    return { args: ["--model", "openai/" + model, "--openai-api-base", endpoint], env: { OPENAI_API_KEY: key(env) } };
  },
};

const continueCli: Target = {
  id: "continue", name: "Continue CLI", command: "cn", protocol: "chat",
  note: "Provide SANDBASE_API_KEY to Continue's secret resolver. Default setup puts this model first.",
  paths: env => [join(env.CONTINUE_GLOBAL_DIR || join(env.HOME!, ".continue"), "config.yaml")],
  plan(model, makeDefault, env) {
    return [yamlPlan(this.paths(env)[0]!, {
      header: { name: "SandBase", version: "1.0.0", schema: "v1" },
      entry: {
        list: "models", first: makeDefault,
        matches: item => item.apiBase === endpoint && item.provider === "openai",
        item: { name: "SandBase " + model, provider: "openai", model, apiBase: endpoint,
          apiKey: "${{ secrets.SANDBASE_API_KEY }}", roles: ["chat"] },
      },
    })];
  },
};

const goose: Target = {
  id: "goose", name: "Goose", command: "goose", protocol: "chat",
  paths(env) {
    const dir = process.platform === "win32"
      ? join(env.APPDATA || join(env.HOME!, "AppData", "Roaming"), "Block", "goose", "config")
      : join(env.XDG_CONFIG_HOME || join(env.HOME!, ".config"), "goose");
    return [join(dir, "config.yaml"), join(dir, "custom_providers", "sandbase.json")];
  },
  plan(model, makeDefault, env) {
    const [config, provider] = this.paths(env);
    const result = [jsonFile(provider!, doc => {
      if (Object.keys(doc).length && (doc.name !== "sandbase" || doc.base_url !== endpoint + "/chat/completions"))
        throw new Error("A different Goose custom provider occupies sandbase.json.");
      const values = {
        name: "sandbase", engine: "openai", display_name: "SandBase", description: "SandBase LLM API",
        api_key_env: keyEnv, base_url: endpoint + "/chat/completions",
        models: [{ name: model, context_limit: 128000 }], supports_streaming: true,
      };
      return Object.entries(values).map(([name, value]) => [[name], value]);
    })];
    if (makeDefault) result.push(yamlPlan(config!, { fields: { GOOSE_PROVIDER: "sandbase", GOOSE_MODEL: model } }));
    return result;
  },
};

// Cline CLI 3.0.77, schema version 1. Avoid passing credentials to cline auth
// via argv. Do not repurpose another gateway's openai-compatible slot.
const cline: Target = {
  id: "cline", name: "Cline CLI", command: "cline", protocol: "chat", note: plaintext,
  paths: env => [join(env.HOME!, ".cline", "data", "settings", "providers.json")],
  plan(model, makeDefault, env) {
    let updatedAt: string | undefined;
    const file = jsonFile(this.paths(env)[0]!, doc => {
      if (doc.version !== undefined && doc.version !== 1) throw new Error("Unsupported Cline provider settings version.");
      const id = "openai-compatible";
      const path = ["providers", id];
      const found = lookup(doc, path);
      if (found && lookup(doc, [...path, "settings", "baseUrl"]) !== endpoint)
        throw new Error("Cline already has another OpenAI-compatible endpoint. Use --once.");
      const changes: Change[] = [
        [["version"], 1],
        [[...path, "tokenSource"], "manual"],
        [[...path, "updatedAt"], updatedAt ?? lookup(doc, [...path, "updatedAt"]) ?? new Date().toISOString()],
      ];
      if (!doc.modes) changes.push([["modes"], {}]);
      const settings = { provider: id, model, apiKey: key(env), baseUrl: endpoint };
      for (const [name, value] of Object.entries(settings)) changes.push([[...path, "settings", name], value]);
      if (makeDefault) changes.push([["lastUsedProvider"], id]);
      return changes;
    });
    return [{ ...file, apply(before, current?: string) {
      updatedAt = undefined;
      if (current) {
        let provider;
        try { provider = JSON.parse(current).providers?.["openai-compatible"]; }
        catch { throw new Error("Cannot read Cline provider settings."); }
        if (provider?.settings?.model === model && provider?.settings?.baseUrl === endpoint &&
            provider?.settings?.apiKey === key(env) && typeof provider.updatedAt === "string")
          updatedAt = provider.updatedAt;
      }
      return file.apply(before);
    } }];
  },
};

export const formatTargets: Target[] = [codex, dsh, hermes, mini, aider, continueCli, goose, cline];
