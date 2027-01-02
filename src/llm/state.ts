import { lstat, mkdir, readFile, rm } from "node:fs/promises";
import { dirname, isAbsolute, join, resolve } from "node:path";
import { createHash } from "node:crypto";
import { atomicWrite } from "../fs-safe.js";
import { sandbaseHome } from "../paths.js";
import type { Env, Target } from "./types.js";

// Each entry is tied to the exact config path. Never use a path read from a
// backup as a write destination (a user may have switched profiles).
interface Saved {
  path: string;
  original?: string;
  applied?: string;
  digest: string;
}
interface State {
  model: string;
  makeDefault: boolean;
  files: Saved[];
}
const hash = (s: string) => createHash("sha256").update(s).digest("hex");
const stateFile = (t: Target, env: Env) => join(sandbaseHome(env), "llm", t.id + ".json");

async function read(path: string): Promise<string | undefined> {
  if (!isAbsolute(path)) throw new Error("Use absolute configuration paths.");
  try {
    const info = await lstat(path);
    if (!info.isFile() || info.nlink !== 1 || info.size > 8 * 1024 * 1024)
      throw new Error("Expected a regular, unlinked configuration file up to 8 MiB.");
    const data = await readFile(path);
    const text = data.toString("utf8");
    if (!Buffer.from(text).equals(data)) throw new Error("Configuration must be UTF-8.");
    return text;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return undefined;
    throw err;
  }
}

export async function saved(t: Target, env: Env): Promise<State | undefined> {
  const raw = await read(stateFile(t, env));
  if (raw === undefined) return;
  try {
    const state = JSON.parse(raw) as State;
    if (typeof state.model !== "string" || !/^[a-zA-Z0-9._:/-]{1,256}$/.test(state.model) ||
        typeof state.makeDefault !== "boolean" || !Array.isArray(state.files) ||
        !state.files.every(f => typeof f.path === "string" && typeof f.digest === "string" &&
          (f.original === undefined || typeof f.original === "string") &&
          (f.applied === undefined || typeof f.applied === "string" && hash(f.applied) === f.digest))) throw new Error();
    return state;
  } catch { throw new Error("Invalid SandBase backup. Inspect it before proceeding."); }
}

export async function status(t: Target, env: Env) {
  const s = await saved(t, env);
  if (!s) return;
  const expected = t.paths(env);
  for (const f of s.files) {
    if (!expected.includes(f.path)) return "profile changed";
    const text = await read(f.path);
    if (text === undefined || hash(text) !== f.digest) return "config changed";
  }
  return "SandBase · " + s.model;
}

interface Change { path: string; before: string | undefined; after: string | undefined }
async function replace(change: Change) {
  if (await read(change.path) !== change.before) throw new Error("Configuration changed during setup. Retry after closing your editor.");
  if (change.after === undefined) await rm(change.path);
  else await atomicWrite(change.path, change.after);
}

// A second invocation cannot interleave its backup with our edits. Prepare
// all files before writing and roll back earlier files on a later failure.
export async function configure(t: Target, env: Env, next: {model: string; makeDefault: boolean} | undefined, dry: boolean) {
  const path = stateFile(t, env);
  const lock = path + ".lock";
  if (!dry) {
    await mkdir(dirname(path), { recursive: true, mode: 0o700 });
    await mkdir(lock, { mode: 0o700 }).catch(() => { throw new Error("Cannot acquire the SandBase configuration lock. Check for another setup process."); });
  }
  try {
    const old = await saved(t, env);
    if (!old && !next) throw new Error("No SandBase configuration to undo.");
    if (old?.makeDefault && next && !next.makeDefault)
      throw new Error("SandBase is already the default. Use --default to switch, or --undo before --add.");
    // Undo never needs a live credential. Only the revert functions of the
    // previous plan are used, never its proposed settings.
    const previous = old && t.plan(old.model, old.makeDefault, { ...env, SANDBASE_API_KEY: "undo-placeholder" });
    const desired = next && t.plan(next.model, next.makeDefault, env);
    const plans = [...(desired ?? []), ...(previous ?? []).filter(p => !desired?.some(d => d.path === p.path))];
    if (!plans.length || new Set([path, ...plans.map(p => p.path)].map(p => resolve(p))).size !== plans.length + 1 ||
        old && (old.files.length !== previous?.length || old.files.some((f,i) => f.path !== previous?.[i]?.path))) {
      throw new Error("Configuration paths changed. Restore the original profile before switching or undoing.");
    }
    const files: Saved[] = [];
    const changes: Change[] = [];
    for (const plan of plans) {
      const before = await read(plan.path);
      const i = previous?.findIndex(p => p.path === plan.path) ?? -1;
      const f = old?.files[i];
      let baseline = before;
      if (f) {
        if (before === undefined) throw new Error("Managed file was removed. Refusing to recreate it.");
        if (hash(before) === f.digest) baseline = f.original;
        else {
          let applied = f.applied;
          if (applied === undefined && env.SANDBASE_API_KEY && old) {
            // Recover the previous patch in memory only if the supplied key
            // reproduces the exact saved digest. Never persist a second key.
            const candidate = t.plan(old.model, old.makeDefault, env)[i]!.apply(f.original, before);
            if (hash(candidate) === f.digest) applied = candidate;
          }
          if (applied === undefined) throw new Error("A credential-bearing file changed. Supply the original key or review the local backup before restoring.");
          baseline = previous![i]!.revert(f.original, applied, before);
        }
      }
      const active = desired?.includes(plan);
      const after = active ? plan.apply(baseline, before) : baseline;
      if (after !== undefined && active) {
        const file: Saved = { path: plan.path, digest: hash(after) };
        if (baseline !== undefined) file.original = baseline;
        // Do not copy a newly injected workspace key into transaction history.
        if (!env.SANDBASE_API_KEY || !after.includes(env.SANDBASE_API_KEY)) file.applied = after;
        files.push(file);
      }
      if (after !== before) changes.push({ path: plan.path, before, after });
    }
    if (!dry) {
      const finished: Change[] = [];
      try {
        const state = next ? JSON.stringify({ ...next, files }) : undefined;
        if (state && Buffer.byteLength(state) > 8 * 1024 * 1024) throw new Error("Configuration is too large to back up.");
        const before = await read(path);
        // Persist the original bytes before touching a client. On undo, keep
        // the backup until every client file has been restored.
        if (state !== before) {
          const update = { path, before, after: state };
          if (next) changes.unshift(update);
          else changes.push(update);
        }
        for (const change of changes) { await replace(change); finished.push(change); }
      } catch (err) {
        for (const c of finished.reverse()) await replace({ path: c.path, before: c.after, after: c.before });
        throw err;
      }
    }
    return changes.filter(c => c.path !== path).map(c => c.path);
  } finally {
    if (!dry) await rm(lock, { recursive: true, force: true });
  }
}
