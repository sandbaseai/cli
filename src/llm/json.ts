import { existsSync } from "node:fs";
import { join } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { isMap, jsonFile, lookup, type Change, type ObjectMap } from "./json-file.js";
import { BASE, type Env, type FilePlan, type Target } from "./types.js";

const v1 = BASE + "/v1";
const provider = "sandbase";
const envReference = "${SANDBASE_API_KEY}";
const keyName = "SANDBASE_API_KEY";
const json5Note = "JSON5 syntax beyond JSONC is normalized to JSON on write. Undo restores the original file if unchanged.";
const home = (env: Env) => env.HOME!;
const config = (env: Env) => env.XDG_CONFIG_HOME || join(home(env), ".config");

function jsonPath(file: string) {
  return !existsSync(file) && existsSync(file + "c") ? file + "c" : file;
}

// Existing user-defined providers named sandbase must never be silently replaced.
function add(doc: ObjectMap, keys: string[], value: unknown): Change {
  const prior = lookup(doc, keys);
  if (prior !== undefined && !isDeepStrictEqual(prior, value)) {
    throw new Error("The client already has a different SandBase provider. Resolve it before adding this one.");
  }
  return [keys, value];
}

type JsonTarget = Omit<Target, "plan" | "paths"> & {
  path: (env: Env) => string;
  json5?: boolean;
  edits(doc: ObjectMap, model: string, activate: boolean): Change[];
};
function target({ path, json5, edits, ...meta }: JsonTarget): Target {
  return {
    ...meta,
    paths: env => [path(env)],
    plan: (model, activate, env) => [jsonFile(path(env), doc => edits(doc, model, activate), json5)],
  };
}

// https://code.claude.com/docs/en/settings
const claude = target({
  id: "claude", name: "Claude Code", command: "claude", protocol: "messages",
  path: env => join(env.CLAUDE_CONFIG_DIR || join(home(env), ".claude"), "settings.json"),
  defaultOnly: true,
  note: "Uses apiKeyHelper to read SANDBASE_API_KEY from the launching environment. Unset other Anthropic credentials first.",
  edits(doc, model) {
    const fields = ["ANTHROPIC_AUTH_TOKEN", "ANTHROPIC_API_KEY"];
    if (fields.some(field => lookup(doc, ["env", field]) !== undefined)) {
      throw new Error("Claude settings already supply Anthropic credentials. Remove them first or use an isolated session.");
    }
    const helper = "node -e \"process.stdout.write(process.env.SANDBASE_API_KEY || '')\"";
    return [
      [["apiKeyHelper"], helper],
      [["env", "ANTHROPIC_BASE_URL"], BASE],
      [["env", "ANTHROPIC_MODEL"], model],
      [["env", "ANTHROPIC_DEFAULT_OPUS_MODEL"], model],
      [["env", "ANTHROPIC_DEFAULT_SONNET_MODEL"], model],
      [["env", "ANTHROPIC_DEFAULT_HAIKU_MODEL"], model],
      [["model"], model],
    ];
  },
  launch(model, env) {
    return { args: ["--model", model], env: {
      ANTHROPIC_BASE_URL: BASE, ANTHROPIC_AUTH_TOKEN: env.SANDBASE_API_KEY, ANTHROPIC_API_KEY: undefined,
    } };
  },
});

// https://opencode.ai/docs/providers/ and https://kilo.ai/docs/cli/
function compatibleProvider(model: string) {
  return {
    name: "SandBase", npm: "@ai-sdk/openai-compatible",
    options: { baseURL: v1, apiKey: "{env:SANDBASE_API_KEY}" },
    models: { [model]: { name: model, tool_call: true } },
  };
}
function compatibleEdits(doc: ObjectMap, model: string, activate: boolean): Change[] {
  const edits = [add(doc, ["provider", provider], compatibleProvider(model))];
  if (activate) edits.push([["model"], provider + "/" + model]);
  return edits;
}

const opencode = target({
  id: "opencode", name: "OpenCode", command: "opencode", protocol: "chat",
  path: env => env.OPENCODE_CONFIG || jsonPath(join(config(env), "opencode", "opencode.json")),
  edits: compatibleEdits,
  launch(model) {
    const inline = { provider: { [provider]: compatibleProvider(model) } };
    return { args: ["--model", provider + "/" + model], env: { OPENCODE_CONFIG_CONTENT: JSON.stringify(inline) } };
  },
});
const kilo = target({
  id: "kilo", name: "Kilo Code", command: "kilo", protocol: "chat",
  path: env => env.KILO_CONFIG || jsonPath(join(config(env), "kilo", "kilo.json")),
  json5: true, note: json5Note, edits: compatibleEdits,
});

// https://docs.openclaw.ai/concepts/model-providers
const openclaw = target({
  id: "openclaw", name: "OpenClaw", command: "openclaw", protocol: "chat",
  path: env => env.OPENCLAW_CONFIG_PATH || join(env.OPENCLAW_STATE_DIR || join(home(env), ".openclaw"), "openclaw.json"),
  json5: true, note: json5Note,
  edits(doc, model, activate) {
    const selected = provider + "/" + model;
    const edits = [add(doc, ["models", "providers", provider], {
      api: "openai-completions", apiKey: envReference, baseUrl: v1, models: [{ id: model, name: model }],
    })];
    if (lookup(doc, ["agents", "defaults", "models"]) !== undefined &&
        lookup(doc, ["agents", "defaults", "models", selected]) === undefined) {
      edits.push([["agents", "defaults", "models", selected], {}]);
    }
    if (activate) {
      const key = ["agents", "defaults", "model"];
      if (typeof lookup(doc, key) !== "string") key.push("primary");
      edits.push([key, selected]);
    }
    return edits;
  },
});

// https://qwenlm.github.io/qwen-code-docs/en/users/configuration/settings/
const qwen = target({
  id: "qwen", name: "Qwen Code", command: "qwen", protocol: "chat",
  path: env => join(home(env), ".qwen", "settings.json"),
  edits(doc, model, activate) {
    const edits = [
      add(doc, ["modelProviders", provider], [{ id: model, name: model, baseUrl: v1, envKey: keyName }]),
      add(doc, ["providerProtocol", provider], "openai"),
    ];
    if (activate) {
      edits.push([["security", "auth", "selectedType"], "openai"], [["model", "name"], model]);
      // Qwen remembers the URL of the previous model picker selection.
      if (lookup(doc, ["model", "baseUrl"]) !== undefined) edits.push([["model", "baseUrl"], v1]);
    }
    return edits;
  },
});

// https://github.com/charmbracelet/crush#configuration
const crush = target({
  id: "crush", name: "Crush", command: "crush", protocol: "chat",
  path: env => env.CRUSH_GLOBAL_CONFIG || join(config(env), "crush", "crush.json"),
  edits(doc, model, activate) {
    const edits = [add(doc, ["providers", provider], {
      name: "SandBase", type: "openai-compat", api_key: "$SANDBASE_API_KEY", base_url: v1,
      models: [{ id: model, name: model, context_window: 128000, default_max_tokens: 16000 }],
    })];
    if (activate) {
      for (const size of ["large", "small"]) {
        edits.push([["models", size, "provider"], provider], [["models", size, "model"], model]);
      }
    }
    return edits;
  },
});

// https://docs.factory.ai/cli/byok/overview
const droid = target({
  id: "droid", name: "Factory Droid", command: "droid", protocol: "chat",
  path: env => join(home(env), ".factory", "settings.json"),
  edits(doc, model, activate) {
    const entries = doc.customModels === undefined ? [] : doc.customModels;
    if (!Array.isArray(entries)) throw new Error("Factory customModels must be an array.");
    const custom = {
      model, displayName: "SandBase " + model, baseUrl: v1, apiKey: envReference,
      provider: "generic-chat-completion-api", maxOutputTokens: 16000,
    };
    const existing = entries.find(item => isMap(item) && item.model === model);
    const edits: Change[] = [];
    if (!existing) edits.push([["customModels"], [...entries, custom]]);
    else if (!isDeepStrictEqual(existing, custom)) throw new Error("Factory already has a custom model with this ID.");
    if (activate) edits.push([["sessionDefaultSettings", "model"], "custom:" + model]);
    return edits;
  },
});

const googleEnv = (env: Env): Env => ({
  GOOGLE_GEMINI_BASE_URL: BASE, GEMINI_API_KEY: env.SANDBASE_API_KEY, GOOGLE_API_KEY: undefined,
  GOOGLE_GENAI_USE_VERTEXAI: undefined,
});
const bareGemini = (model: string) => model.replace(/^google\//, "");

// https://geminicli.com/docs/get-started/configuration/
function dotenv(path: string, env: Env): FilePlan {
  const marker = "# SandBase Gemini CLI";
  const credentials = /^\s*(?:export\s+)?(?:GOOGLE_GEMINI_BASE_URL|GEMINI_API_KEY)\s*=/m;
  return {
    path,
    apply(before = "") {
      const key = env.SANDBASE_API_KEY;
      if (!key || !/^[a-z0-9._-]+$/i.test(key)) throw new Error("A valid SANDBASE_API_KEY is required for Gemini CLI.");
      const suffix = [marker, "GOOGLE_GEMINI_BASE_URL=" + BASE, "GEMINI_API_KEY=" + key, ""].join("\n");
      if (before.endsWith(suffix)) return before;
      if (credentials.test(before) || before.includes(marker)) {
        throw new Error("Gemini .env already contains an endpoint or credential. Resolve it before applying.");
      }
      return before + (before && !before.endsWith("\n") ? "\n" : "") + suffix;
    },
    revert(original, applied, current) {
      if (applied === current) return original;
      const managed = applied.slice(applied.lastIndexOf(marker));
      if (!current.includes(managed) || current.indexOf(managed) !== current.lastIndexOf(managed)) {
        throw new Error("Gemini environment settings have changed since setup.");
      }
      return current.replace(managed, "");
    },
  };
}
const gemini: Target = {
  id: "gemini", name: "Gemini CLI", command: "gemini", protocol: "gemini", defaultOnly: true,
  note: "Gemini CLI stores a plaintext key in ~/.gemini/.env. Start in a trusted folder. Existing shell or project settings may override these values.",
  paths: env => [join(home(env), ".gemini", "settings.json"), join(home(env), ".gemini", ".env")],
  plan(model, _activate, env) {
    const [settings, variables] = this.paths(env);
    return [
      jsonFile(settings!, () => [
        [["security", "auth", "selectedType"], "gemini-api-key"],
        [["model", "name"], bareGemini(model)],
      ]),
      dotenv(variables!, env),
    ];
  },
  launch: (model, env) => ({ args: ["--model", bareGemini(model)], env: googleEnv(env) }),
};

const antigravity = target({
  id: "antigravity", name: "Antigravity CLI", command: "agy", protocol: "gemini",
  path: env => join(home(env), ".gemini", "antigravity-cli", "settings.json"),
  defaultOnly: true, isolatedLaunch: true,
  note: "agy reads the endpoint and key from the shell. Use --once, or set GOOGLE_GEMINI_BASE_URL=https://api.sandbase.ai and GEMINI_API_KEY from SANDBASE_API_KEY before starting agy.",
  // https://antigravity.google/docs/settings/ and /docs/cli/reference/
  // agy 1.6.7 keeps custom models in a map and saves its selection by
  // label. The endpoint comes from the environment. Putting the host inside
  // modelName as well would include it in the API's model path.
  edits(doc, model) {
    const label = "SandBase " + bareGemini(model);
    return [
      [["modelProvider"], "gemini"],
      add(doc, ["customModelsConfig", "customModels", provider], {
        label, modelName: "gemini-api://models/" + bareGemini(model),
      }),
      [["model"], label],
    ];
  },
  launch: (_model, env) => ({ args: ["--model", provider], env: googleEnv(env) }),
});

export const jsonTargets: Target[] = [claude, opencode, openclaw, kilo, qwen, crush, droid, antigravity, gemini];
