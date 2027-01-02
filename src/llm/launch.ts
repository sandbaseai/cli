import { spawn } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, relative, isAbsolute } from "node:path";
import { atomicWrite } from "../fs-safe.js";
import { executable } from "./detect.js";
import type { Env, Target } from "./types.js";

export async function launch(t: Target, model: string, env: Env) {
  const bin = executable(t, env);
  if (!bin) throw new Error("No CLI executable found. Install " + t.command + " and check PATH.");
  const isolated = !t.launch || t.isolatedLaunch;
  const home = isolated ? await mkdtemp(join(tmpdir(), "sandbase-session-")) : undefined;
  try {
    const child = { ...env };
    if (home) {
      for (const k of Object.keys(child)) {
        if (/^(XDG_|CODEX_|DSH_|CLAUDE_|OPENCODE_|KILO_|GEMINI_|QWEN_|HERMES_|MINIAGENT_|MINI_AGENT_|GOOSE_|OPENCLAW_|CRUSH_|CONTINUE_|CLINE_|AIDER_|FACTORY_|ANTHROPIC_|OPENAI_|GOOGLE_|AGY_)/.test(k)) delete child[k];
      }
      Object.assign(child, { HOME: home, USERPROFILE: home, APPDATA: home, LOCALAPPDATA: home });
      for (const p of t.plan(model, true, child)) {
        const rel = relative(home, p.path);
        if (!rel || rel.startsWith("..") || isAbsolute(rel)) throw new Error("Unsafe session path.");
        await atomicWrite(p.path, p.apply(undefined));
      }
    }
    const spec = t.launch?.(model, child) ?? { args: [], env: {} };
    Object.assign(child, spec.env);
    // Never interpolate the model or user paths into a shell command.
    if (process.platform === "win32" && /\.(?:cmd|bat)$/i.test(bin))
      throw new Error("For a temporary session on Windows, install the native .exe or use WSL.");
    return await new Promise<number>((resolve, reject) => {
      const proc = spawn(bin, spec.args, { env: child, stdio: "inherit", shell: false });
      const interrupt = () => proc.kill("SIGINT");
      const terminate = () => proc.kill("SIGTERM");
      process.on("SIGINT", interrupt);
      process.on("SIGTERM", terminate);
      proc.once("error", reject);
      proc.once("close", code => {
        process.off("SIGINT", interrupt);
        process.off("SIGTERM", terminate);
        resolve(code ?? 1);
      });
    });
  } finally {
    if (home) await rm(home, { recursive: true, force: true });
  }
}
