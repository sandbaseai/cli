import { join } from "node:path";
import { isDeepStrictEqual as equal } from "node:util";
import { parse, stringify } from "smol-toml";
import { BASE, type Env, type FilePlan, type Target } from "./types.js";

const provider = Object.assign(Object.create(null) as Record<string, string>, {
  name: "SandBase", base_url: BASE + "/v1", env_key: "SANDBASE_API_KEY", wire_api: "responses",
});
const providerText = stringify({ model_providers: { sandbase: provider } }).trim();
const rootKeys = ["model", "model_provider"] as const;
function read(text = "") {
  try { return parse(text, { unsafeKeyBehaviour: "throw" }); }
  catch { throw new Error("Cannot edit invalid Codex TOML."); }
}

function table(value: unknown): Record<string, unknown> {
  if (value === undefined) return {};
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid Codex provider table.");
  return value as Record<string, unknown>;
}

// Avoid serializing the whole user file, which would remove comments and
// normalize unrelated settings. Validate the complete semantic diff afterward.
function edit(text: string, fields: Record<string, unknown>, remove: boolean) {
  const expected = read(text);
  const providers = table(expected.model_providers);
  const existing = providers.sandbase;
  if (existing !== undefined && !equal(existing, provider)) throw new Error("Conflicting Codex SandBase provider.");
  if (remove) {
    if (!text.includes(providerText)) throw new Error("The Codex provider block changed.");
    text = text.replace(providerText, "");
    delete providers.sandbase;
    if (!Object.keys(providers).length && !/^\s*\[model_providers\]/m.test(text)) delete expected.model_providers;
  } else if (existing === undefined) {
    text = text.trimEnd() + (text.trim() ? "\n\n" : "") + providerText + "\n";
    expected.model_providers = Object.assign(Object.create(null), providers, { sandbase: provider });
  }
  for (const key of rootKeys) {
    const value = fields[key];
    if (value !== undefined && typeof value !== "string") throw new Error("Invalid Codex model field.");
    if (expected[key] === value) continue;
    const expression = new RegExp(String.raw`^([ \t]*${key}[ \t]*=[ \t]*)("(?:[^"\\\n]|\\.)*"|'[^'\n]*')([ \t]*(?:#.*)?)$`, "m");
    if (expected[key] === undefined) {
      text = key + " = " + JSON.stringify(value) + "\n" + text;
    } else {
      text = text.replace(expression, (_, prefix, _value, suffix) =>
        value === undefined ? suffix : prefix + JSON.stringify(value) + suffix);
    }
    if (value === undefined) delete expected[key];
    else expected[key] = value;
  }
  if (!equal(read(text), expected)) throw new Error("Cannot safely edit this Codex config. Use a separate profile.");
  return text;
}

function codexFile(path: string, model: string): FilePlan {
  return {
    path,
    apply(before) { return edit(before ?? "", { model, model_provider: "sandbase" }, false); },
    revert(before, applied, current) {
      if (applied === current) return before;
      const original = read(before), now = read(current);
      if (now.model !== model || now.model_provider !== "sandbase" ||
          !equal(table(now.model_providers).sandbase, provider)) throw new Error("The managed Codex settings changed.");
      return edit(current, original, table(original.model_providers).sandbase === undefined);
    },
  };
}

function home(env: Env) {
  return env.CODEX_HOME || join(env.HOME!, ".codex");
}

export const codex: Target = {
  id: "codex", name: "Codex", command: "codex", protocol: "responses",
  note: "For profile-only setup, launch with codex --profile sandbase (requires file-based profiles).",
  paths: env => [join(home(env), "config.toml"), join(home(env), "sandbase.config.toml")],
  plan(model, makeDefault, env) {
    return [codexFile(this.paths(env)[makeDefault ? 0 : 1]!, model)];
  },
  launch(model) {
    const args = Object.entries(provider).flatMap(([key, value]) =>
      ["-c", "model_providers.sandbase." + key + "=" + JSON.stringify(value)]);
    args.push("-c", 'model_provider="sandbase"', "--model", model);
    return { args, env: {} };
  },
};
