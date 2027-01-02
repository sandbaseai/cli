import { accessSync, constants, existsSync, statSync } from "node:fs";
import { delimiter, isAbsolute, join } from "node:path";
import type { Env, Target } from "./types.js";
import { status } from "./state.js";

const apps: Record<string,string> = { opencode: "OpenCode", antigravity: "Antigravity", dsh: "DeepSeek Harness", codex: "Codex", claude: "Claude" };

// Discovery never spawns third-party binaries or traverses the user's home.
export function executable(t: Target, env: Env): string | undefined {
  const home = env.HOME!;
  const dirs = (env.PATH || "").split(delimiter).filter(isAbsolute);
  const win = process.platform === "win32";
  const suffixes = win ? [".exe", ".cmd", ".bat"] : [""];
  if (win) {
    if (env.APPDATA) dirs.push(join(env.APPDATA, "npm"));
    if (env.LOCALAPPDATA) dirs.push(join(env.LOCALAPPDATA, "Microsoft", "WindowsApps"), join(env.LOCALAPPDATA, "Programs", t.command));
  } else {
    dirs.push(join(home, ".local/bin"), join(home, ".npm-global/bin"), join(home, ".bun/bin"),
      join(home, "." + t.command, "bin"), "/opt/homebrew/bin", "/usr/local/bin");
  }
  for (const dir of new Set(dirs)) {
    for (const ext of suffixes) {
      const file = join(dir, t.command + ext);
      try {
        accessSync(file, constants.X_OK);
        if (statSync(file).isFile()) return file;
      } catch { /* Candidate absent or inaccessible. */ }
    }
  }
}

export async function detect(t: Target, env: Env) {
  const file = executable(t, env);
  const paths = t.paths(env);
  const app = apps[t.id];
  const desktop = process.platform === "darwin" && app &&
    ["/Applications", join(env.HOME!, "Applications")].some(d => existsSync(join(d, app + ".app")));
  const managed = await status(t, env).catch(() => "check backup");
  return { id: t.id, name: t.name, command: t.command, protocol: t.protocol,
    executable: file ?? null, paths, managed: managed ?? null,
    status: file ? "installed" : paths.some(p => existsSync(p)) ? "config found" : desktop ? "desktop only" : "not detected" };
}
