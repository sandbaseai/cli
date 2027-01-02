import { catalogRunner } from "../catalog.js";
import { homedir } from "node:os";
import { parseArgs } from "node:util";
import { formatTargets } from "./formats.js";
import { jsonTargets } from "./json.js";
import { detect, executable } from "./detect.js";
import { configure, saved } from "./state.js";
import { launch } from "./launch.js";
import { compatible, models, testModel } from "./models.js";
import type { Env, Target } from "./types.js";

export const targets = [...jsonTargets, ...formatTargets];
const help = `Usage: ${catalogRunner()} llm [list | <agent>] [options]

  list [--json]          Discover clients and managed profiles offline
  --model <vendor/id>    Choose a model (interactive search if omitted)
  --add                  Register a provider without changing the default
  --default              Set the default model
  --once                 Launch the CLI for one session
  --test                 Send one billable probe for one named agent
  --undo                 Restore the previous configuration
  --dry-run              Offline preview without changes
  -y, --yes              Confirm --add, --default or --undo without prompting

Use SANDBASE_API_KEY from https://www.sandbase.ai/console/keys.
A normal setup checks the model list without sending prompts.
Examples:
  sandbase llm
  ${catalogRunner()} llm opencode --model deepseek/deepseek-v4.1-flash-1214 --default --dry-run
  ${catalogRunner()} llm codex --test --model openai/gpt-5.4-mini
  ${catalogRunner()} llm claude --undo
`;
const aliases = new Map([["claude-code", "claude"], ["gemini-cli", "gemini"], ["qwen-code", "qwen"]]);
function options(args: string[]) {
  const { positionals, values, tokens } = parseArgs({ args, allowPositionals: true, tokens: true, options: {
    model: { type: "string" }, add: { type: "boolean" }, default: { type: "boolean" },
    once: { type: "boolean" }, undo: { type: "boolean" }, test: { type: "boolean" },
    "dry-run": { type: "boolean" }, json: { type: "boolean" }, yes: { type: "boolean", short: "y" },
  } });
  const flags = tokens.filter(t => t.kind === "option").map(t => t.name);
  const [agent] = positionals;
  if (new Set(flags).size !== flags.length || positionals.length > 1 ||
      [values.add, values.default, values.once, values.test, values.undo].filter(Boolean).length > 1 ||
      (values.once || values.test) && (values["dry-run"] || values.yes) ||
      values.undo && values.model !== undefined || values.model === "" ||
      agent === "list" && flags.some(f => f !== "json") || values.json && agent !== "list")
    throw new Error();
  return { ...values, agent };
}

async function choose(t: Target, env: Env, opts: ReturnType<typeof options>, tty: boolean) {
  const dry = !!opts["dry-run"];
  const key = env.SANDBASE_API_KEY;
  if (opts.add && t.defaultOnly) throw new Error("This client requires --default or --once.");
  if (!opts.undo && !dry && !key) throw new Error("Set SANDBASE_API_KEY in your environment. Create a key at https://www.sandbase.ai/console/keys.");
  if (opts.model && !compatible(t.protocol, opts.model)) throw new Error("Invalid model ID or incompatible protocol (" + t.protocol + ").");
  let mode = opts.undo ? "undo" : opts.test ? "test" : opts.once ? "once" : opts.add ? "add" : opts.default ? "default" : "";
  const current = opts.once ? undefined : await saved(t, env);
  let model = opts.model;
  if (!opts.undo) {
    if (!model && (dry || opts.test)) model = current?.model;
    if (dry && !model) model = ({ messages: "anthropic/claude-sonnet-5", chat: "deepseek/deepseek-v4.1-flash-1214",
      responses: "openai/gpt-5.4-mini", gemini: "google/gemini-3.5-flash-lite" })[t.protocol];
    if (!model && !tty) throw new Error("Pass --model vendor/id or use an interactive terminal.");
    if (!dry) {
      const choices = await models(t.protocol, key!);
      if (!choices.length) throw new Error("No models found for " + t.protocol + ".");
      if (!model) {
        const { default: search } = await import("@inquirer/search");
        model = await search<string>({ message: t.name + " · Search models (" + t.protocol + ")",
          source: term => choices.filter(c => c.id.toLowerCase().includes((term ?? "").toLowerCase()))
            .map(c => ({ value: c.id, name: c.id + (c.price ? "  " + c.price : "") })) });
      }
      if (!choices.some(c => c.id === model)) throw new Error("Model unavailable for this key and protocol. Check the exact model ID.");
    }
  }
  if (!mode && tty && !dry && !opts.yes) {
    const { default: select } = await import("@inquirer/select");
    mode = await select({ message: "How should " + t.name + " use SandBase?", choices: [
      ...(!t.defaultOnly && !current?.makeDefault ? [{ name: "Add provider, keep current default", value: "add" }] : []),
      { name: "Set as default", value: "default" },
      { name: "Launch once", value: "once" },
    ] });
  }
  mode ||= t.defaultOnly || current?.makeDefault ? "default" : "add";
  console.log([t.name, t.protocol, mode, model].filter(Boolean).join(" · "));
  if (mode === "test") {
    await testModel(t.protocol, key!, model!);
    console.log("Received text and a complete stream. No configuration changed.");
    return 0;
  }
  if (t.id === "claude" && !opts.undo && mode !== "once" && (env.ANTHROPIC_AUTH_TOKEN || env.ANTHROPIC_API_KEY))
    throw new Error("Unset ANTHROPIC_AUTH_TOKEN and ANTHROPIC_API_KEY first, or use --once.");
  if (t.note && !opts.undo) console.log(t.note);
  if (mode === "once") {
    console.log("Launching " + t.command + " · " + (executable(t, env) ?? "not detected"));
    return launch(t, model!, env);
  }
  const next = opts.undo ? undefined : { model: model!, makeDefault: mode === "default" };
  const preview = await configure(t, env, next, true);
  for (const file of preview) console.log("  " + file);
  if (!preview.length) console.log("No client file changes.");
  if (dry) { console.log("Dry run. No files written or requests sent."); return 0; }
  if (!opts.yes) {
    if (!tty) throw new Error("Use --" + mode + " --yes to confirm or --dry-run to preview.");
    const { default: confirm } = await import("@inquirer/confirm");
    if (!(await confirm({ message: "Apply these changes?", default: false }))) return 0;
  }
  await configure(t, env, next, false);
  if (opts.undo) console.log("Restored previous settings.");
  else {
    const hint = t.id === "antigravity" ? "Saved the model. Start agy with the Gemini environment variables above."
      : "Saved. Restart " + t.command + ".";
    console.log(hint + " Undo with " + catalogRunner() + " llm " + t.id + " --undo");
  }
  return 0;
}

export async function runLLM(args: string[]) {
  if (args.includes("--help") || args.includes("-h")) { console.log(help); return 0; }
  let opts;
  try { opts = options(args); } catch { console.error(help); return 2; }
  if (opts.yes && !opts["dry-run"] && !opts.add && !opts.default && !opts.undo) {
    console.error("Choose --add to keep your current default, --default to switch models, or --undo to restore. Use --dry-run to preview.");
    return 2;
  }
  if (opts.test && !opts.agent) {
    console.error("--test sends one billable request. Specify one agent: " + catalogRunner() + " llm <agent> --test");
    return 2;
  }
  const tty = !!(process.stdin.isTTY && process.stdout.isTTY);
  const env: Env = { ...process.env, HOME: process.env.HOME || homedir() };
  if (opts["dry-run"] && !opts.undo) env.SANDBASE_API_KEY ||= "preview-only";
  try {
    let selected: Target[];
    if (opts.agent === "list" || !opts.agent) {
      const rows = await Promise.all(targets.map(t => detect(t, env)));
      if (opts.agent === "list" || !tty) {
        if (!opts.agent && args.length) throw new Error("Specify an agent.");
        if (opts.json) console.log(JSON.stringify(rows, null, 2));
        else for (const r of rows) console.log([r.id.padEnd(13), r.status.padEnd(14), r.managed ?? "", r.executable ?? r.paths[0]].join("  "));
        return 0;
      }
      const { default: checkbox } = await import("@inquirer/checkbox");
      selected = await checkbox<Target>({ message: "Choose agents (Space to select, Enter to continue)", required: true,
        choices: targets.map((t,i) => ({ disabled: opts.model && !compatible(t.protocol, opts.model) ? "incompatible protocol" : false, name: [t.name, rows[i]!.status, rows[i]!.managed].filter(Boolean).join(" · "), value: t }))
          .sort((a,b) => Number(a.name.includes("not detected")) - Number(b.name.includes("not detected"))) });
    } else {
      const id = aliases.get(opts.agent) ?? opts.agent;
      const t = targets.find(t => t.id === id || t.command === id);
      if (!t) { console.error("Unknown agent. Run " + catalogRunner() + " llm list."); return 2; }
      selected = [t];
    }
    for (const t of selected) {
      const code = await choose(t, env, opts, tty);
      if (code) return code;
    }
    return 0;
  } catch (err) {
    if (err instanceof Error && err.name === "ExitPromptError") return 130;
    const msg = err instanceof Error ? err.message : "LLM setup failed.";
    const key = env.SANDBASE_API_KEY;
    console.error((key ? msg.replaceAll(key, "[redacted]") : msg).replace(/(?:sk|cln)-[A-Za-z0-9_-]+/g, "[redacted]"));
    return 1;
  }
}
