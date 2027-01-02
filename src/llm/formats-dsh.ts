import { join, dirname } from "node:path";
import { existsSync, realpathSync } from "node:fs";
import { executable } from "./detect.js";
import { BASE, type Target, type FilePlan } from "./types.js";
import { yamlPlan } from "./formats-yaml.js";
import { stringify, parseDocument, isSeq, isMap } from "yaml";

export const dsh: Target = {
  id: "dsh", name: "DeepSeek Harness", command: "dsh", protocol: "chat",
  paths(env) {
    const home = env.DSH_HOME || join(env.HOME!, ".dsh");
    return [join(home, "cordis.patch.yml"), join(home, "settings.yaml")];
  },
  plan(model, makeDefault, env) {
    const [patch, settings] = this.paths(env);
    const bin = executable(this, env);
    const root = bin && dirname(dirname(realpathSync(bin)));
    const modules = root ? [join(root, "node_modules", "@deepseek-ai"), dirname(root)] : [];
    const row = modules.some(dir => existsSync(join(dir, "dsh-llm-pi-ai/lib/provider-row.js")));
    const legacy = modules.some(dir => existsSync(join(dir, "dsh-settings-file/package.json")));
    const profile = { apiKeyEnv: "SANDBASE_API_KEY", api: "openai-completions", baseURL: BASE + "/v1", models: [{ id: model }] };
    const selection = { provider: "sandbase", model };
    if (legacy && !row) {
      const field = "llm-pi-ai.providers.sandbase";
      return [yamlPlan(settings!, {
        exclusive: field, fields: { [field]: profile, ...(makeDefault ? { "agent-default-model": selection } : {}) },
      })];
    }
    const entries = row ? [
      { insert: [{ id: "llm-pi-ai-sandbase", name: "@deepseek-ai/dsh-llm-pi-ai/provider", config: { provider: "sandbase", ...profile } }] },
    ] : [{ id: "llm-pi-ai", config: { providers: { sandbase: profile } } }];
    return [patchFile(patch!, stringify([...entries, ...(makeDefault ? [{ id: "agent-default-model", config: selection }] : [])]), row)];
  },
};

// Cordis permits executable tags in unrelated plugin rows. Preserve user text
// byte-for-byte and never resolve custom tags.
function patchFile(path: string, body: string, separate: boolean): FilePlan {
  const start = "# sandbase:begin";
  const block = start + "\n" + body + "# sandbase:end\n";
  return {
    path,
    apply(before = "") {
      if (before.includes(block)) return before;
      if (before.includes(start)) throw new Error("Conflicting SandBase patch.");
      const source = before.replace(/^\s*\[\]\s*$/, "");
      const parsed = parseDocument(source, { prettyErrors: false });
      if (parsed.errors.length || (parsed.contents && !isSeq(parsed.contents))) throw new Error("Invalid DSH patch.");
      if (isSeq(parsed.contents)) for (const entry of parsed.contents.items) {
        if (!isMap(entry)) throw new Error("Expected DSH patch entries.");
        const id: unknown = entry.get("id");
        if (!separate && id === "llm-pi-ai")
          throw new Error("DSH already has a provider dictionary. Upgrade DSH for independent provider registration.");
        const rows = entry.get("insert", true);
        if (id === "llm-pi-ai-sandbase" ||
            isSeq(rows) && rows.items.some(row => isMap(row) && row.get("id") === "llm-pi-ai-sandbase"))
          throw new Error("Conflicting DSH provider.");
      }
      const text = source + (source && !source.endsWith("\n") ? "\n" : "") + block;
      if (parseDocument(text, { prettyErrors: false }).errors.length) throw new Error("Cannot append to this DSH patch.");
      return text;
    },
    revert(original, installed, current) {
      if (current === installed) return original;
      if (!current.includes(block)) throw new Error("DSH provider patch was edited.");
      return current.replace(block, "");
    },
  };
}
