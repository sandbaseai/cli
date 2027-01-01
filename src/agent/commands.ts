// Shell transport for agents: discover → inspect → run → runs get, plus
// balance and key management. Mirrors the sandbase_* MCP tools one-to-one so an
// agent without MCP (or with a broken MCP session) still has a working path,
// and so large results can go straight to disk with -o instead of the context.
import { constants as fsConstants } from "node:fs";
import { access, readFile, rm, stat, writeFile } from "node:fs/promises";
import { basename, dirname, extname, resolve as resolvePath } from "node:path";
import { parseArgs } from "node:util";
import { atomicWrite } from "../fs-safe.js";
import { runner, CONNECT_COMMAND, describeNetworkFailure, httpError, keyFilePath, keysUrl, normalizeApiKey, readStoredKey, resolveEndpoint, SandBaseError, SandBaseMCPClient, toolOutput, validMcpUrl, type FetchLike } from "./client.js";
import { updateNotice } from "./update.js";

export const agentCommands = ["discover", "search", "inspect", "run", "runs", "upload", "balance", "keys"] as const;
export type AgentCommand = typeof agentCommands[number];
export function isAgentCommand(value: string | undefined): value is AgentCommand { return agentCommands.includes(value as AgentCommand); }

export interface AgentDeps { env?: NodeJS.ProcessEnv; fetchImpl?: FetchLike; out?: (text: string) => void; err?: (text: string) => void; sleep?: (ms: number) => Promise<void>; now?: () => number; stdin?: () => Promise<string> }

export const agentUsage = `SandBase agent commands (same capabilities as the sandbase_* MCP tools):
  sandbase search "web search"    (alias for discover)
  sandbase discover -q "<what you need>" [-t llm|api|multimodal|embedding|service] [--vendor <slug>] [-l 10] [-j]
  sandbase inspect <model_id|tool_name> [-j]
  sandbase run <tool_name> [-i '<json>' | -f input.json] [-w] [--timeout 300] [-o result.json] [-j]
  sandbase runs get -r <run_id> [--service <svc_id>] [-w] [--timeout 300] [-o result.json] [-j]
  sandbase runs list [-l 10] [--model <model>] [--service <svc_id>] [-j]
  sandbase upload <file> [-j]   (local image/audio/video → public URL for tools that take a URL)
  sandbase balance [-j]
  sandbase keys add -k - (reads the key from stdin) | keys list | keys remove
Global: --client <client> picks a connected client's credential; SANDBASE_API_KEY overrides all; -j prints JSON.`;

// Only an explicit failure ends a run as failed; any status we do not know
// (IN_QUEUE, created, unknown, …) is treated as still running so agents poll
// instead of giving up or paying for a re-run.
const SUCCEEDED = new Set(["completed", "succeeded", "success", "done"]);
const FAILED = new Set(["failed", "failure", "error", "errored", "cancelled", "canceled", "timeout", "timed_out", "expired", "rejected", "blocked", "stopped"]);
type Phase = "running" | "succeeded" | "failed";
function phaseOf(status: unknown): Phase { const value = String(status ?? "").toLowerCase(); return SUCCEEDED.has(value) ? "succeeded" : FAILED.has(value) ? "failed" : "running"; }
function hasOutput(view: { output?: unknown }): boolean { return view.output !== undefined && view.output !== null; }

interface RunView { run_id?: string; service_id?: string; idempotency_key?: string; tool?: string; status: string; output?: unknown; error?: unknown; cost?: unknown; cost_status?: unknown; hints?: unknown; timed_out?: boolean }

class Output {
  readonly notes: string[] = [];
  constructor(readonly json: boolean, private readonly out: (text: string) => void, private readonly err: (text: string) => void) {}
  print(text: string): void { this.out(text); }
  data(value: Record<string, unknown>): void { this.out(JSON.stringify(this.notes.length ? { ...value, notes: this.notes } : value, null, 2)); }
  error(error: SandBaseError): void {
    if (this.json) this.data({
      error: {
        code: error.code, message: error.message,
        ...(error.hint ? { hint: error.hint } : {}),
        ...(error.upstreamTrace ? { upstream_trace: error.upstreamTrace } : {}),
        ...(error.freeModelTrace ? { free_model_trace: error.freeModelTrace } : {}),
      },
      ...(error.runId ? { run_id: error.runId } : {}),
    });
    else this.err(`Error [${error.code}]: ${error.message}${error.runId ? `\nRun: ${error.runId}` : ""}${error.hint ? `\nNext: ${error.hint}` : ""}`);
  }
  notice(text: string): void { if (this.json) this.notes.push(text); else this.err(text); }
  /** Always stderr (also in -j mode), so stdout stays parseable. */
  progress(text: string): void { this.err(text); }
}

function truncate(value: string, width: number): string { const flat = value.replace(/\s+/g, " ").trim(); return flat.length > width ? `${flat.slice(0, width - 1)}…` : flat; }
function table(headers: string[], rows: string[][]): string {
  const widths = headers.map((header, i) => Math.max(header.length, ...rows.map(row => (row[i] || "").length)));
  const line = (cells: string[]) => cells.map((cell, i) => i === cells.length - 1 ? cell : cell.padEnd(widths[i]!)).join("  ").trimEnd();
  return [line(headers), ...rows.map(line)].join("\n");
}
function trimNumber(value: unknown): string { const text = String(value); return /^-?\d+(\.\d+)?$/.test(text) ? String(Number(text)) : text; }
export function formatPrice(pricing: unknown): string {
  if (!pricing || typeof pricing !== "object") return "see inspect";
  const p = pricing as Record<string, unknown>;
  if (p.input_per_million !== undefined || p.output_per_million !== undefined) return `$${trimNumber(p.input_per_million ?? "?")}/$${trimNumber(p.output_per_million ?? "?")} per 1M tok`;
  if (p.base_price !== undefined && Number(p.base_price) > 0) return `$${trimNumber(p.base_price)}/call`;
  if (typeof p.formula === "string" && p.formula) return "formula (see inspect)";
  return "see inspect";
}
function hintLines(hints: unknown): string[] {
  if (!hints) return [];
  if (Array.isArray(hints)) return hints.filter(item => item !== undefined && item !== null).map(item => typeof item === "string" ? item : JSON.stringify(item));
  if (typeof hints === "object") return Object.entries(hints as Record<string, unknown>).map(([key, value]) => `${key}: ${typeof value === "string" ? value : JSON.stringify(value)}`);
  return [String(hints)];
}
function printHints(out: Output, ...sources: unknown[]): void { const lines = sources.flatMap(hintLines); if (lines.length) out.print(["", "Hints:", ...lines.map(line => `  - ${line}`)].join("\n")); }
/**
 * Files the run produced. The server returns media outputs as `[{url, …}]`
 * (content_type is only added when it can be inferred), so an entry counts as a
 * file when it has a `url` and carries no content of its own. A scraped page's
 * `{url, markdown}`, a tweet row, or a nested avatar is content, not a file.
 */
export function generatedFiles(output: unknown): string[] {
  const isUrl = (value: unknown): value is string => typeof value === "string" && /^https?:\/\/\S+$/.test(value);
  // Keys that make an object a data row rather than a produced file.
  const contentKeys = ["text", "markdown", "md", "html", "content", "title", "body", "snippet", "caption", "summary", "data", "items", "results", "children", "comments", "author", "user"];
  const fileEntry = (entry: unknown): string | undefined => {
    if (isUrl(entry)) return entry;
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) return undefined;
    const record = entry as Record<string, unknown>;
    if (!isUrl(record.url)) return undefined;
    return contentKeys.some(key => record[key] !== undefined) ? undefined : record.url as string;
  };
  const list = (value: unknown): string[] => {
    const entries = Array.isArray(value) ? value : [value];
    return entries.map(fileEntry).filter((url): url is string => !!url);
  };
  let files = list(output);
  // {images: [{url}], seed: 1} / {video: {url}}: a media-named key holds the files.
  if (!files.length && output && typeof output === "object" && !Array.isArray(output)) {
    for (const [key, value] of Object.entries(output)) {
      if (/^(image|video|audio|file|media|clip|frame)s?$/i.test(key)) files = files.concat(list(value));
    }
  }
  return [...new Set(files)].slice(0, 20);
}
function shellQuote(value: string): string { return `'${value.replace(/'/g, `'\\''`)}'`; }
type OptionSpec = Record<string, { type: "string" | "boolean"; short?: string; multiple?: boolean }>;
const commonOptions = { json: { type: "boolean", short: "j" }, client: { type: "string" }, help: { type: "boolean", short: "h" } } as const;
function parse<const T extends OptionSpec>(argv: string[], options: T, usage = agentUsage) {
  try { return parseArgs({ args: argv, options: { ...commonOptions, ...options }, allowPositionals: true, strict: true }); }
  catch (error) { throw new SandBaseError("USAGE", error instanceof Error ? error.message : "Invalid arguments.", `Usage:\n${usage}`); }
}
function parseJsonObject(text: string, label: string): Record<string, unknown> {
  let value: unknown;
  try { value = JSON.parse(text); } catch { throw new SandBaseError("USAGE", `${label} is not valid JSON.`, `Use ${label === "--input" ? "-i" : "-f"} '{"key": "value"}' with the fields from \`sandbase inspect <tool_name>\`.`); }
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new SandBaseError("USAGE", `${label} must be a JSON object.`, "Pass an object such as '{\"prompt\": \"...\"}'.");
  return value as Record<string, unknown>;
}
function positiveSeconds(value: string | undefined, fallback: number): number {
  if (value === undefined) return fallback;
  const seconds = Number(value); if (!Number.isFinite(seconds) || seconds <= 0) throw new SandBaseError("USAGE", "--timeout must be a positive number of seconds.");
  return Math.min(seconds, 3600);
}

async function writeResult(path: string, output: unknown): Promise<void> {
  await writeFile(path, typeof output === "string" ? output : `${JSON.stringify(output ?? null, null, 2)}\n`, "utf8");
}

function runViewFromRun(data: Record<string, unknown>, tool: string): RunView {
  const runId = (data.run_id ?? data.prediction_id ?? data.taskId ?? data.id) as string | undefined;
  // No status and no run id means a synchronous tool answered directly (possibly plain text).
  const syncOutput = data.status === undefined && !runId;
  const output = data.output !== undefined ? data.output : syncOutput ? (Object.keys(data).length === 1 && "text" in data ? data.text : data) : undefined;
  return { ...(runId ? { run_id: String(runId) } : {}), ...(data.service_id ? { service_id: String(data.service_id) } : {}), tool, status: String(data.status ?? (syncOutput ? "completed" : "running")), ...(output !== undefined ? { output } : {}), ...(data.error !== undefined ? { error: data.error } : {}), ...(data.cost !== undefined ? { cost: data.cost } : {}), ...(data.cost_status !== undefined ? { cost_status: data.cost_status } : {}), ...(data.hints !== undefined ? { hints: data.hints } : {}) };
}

/** Fail before spending money when -o cannot be written. */
async function assertWritableOutput(path: string | undefined): Promise<void> {
  if (!path) return;
  try { await access(dirname(resolvePath(path)), fsConstants.W_OK); }
  catch { throw new SandBaseError("USAGE", `Cannot write the output file ${path}: its directory does not exist or is not writable.`, "Pick a writable path for -o; nothing was run."); }
}

interface ResumeOptions { output?: string; client?: string; timeout?: string; json?: boolean; wait?: boolean }

function resumeCommand(view: RunView, options: ResumeOptions, wait: boolean): string {
  const arg = (value: string) => /^[a-zA-Z0-9_./:@-]+$/.test(value) ? value : shellQuote(value);
  return [
    `${runner} runs get -r`, arg(view.run_id!),
    ...(view.service_id ? ["--service", arg(view.service_id)] : []),
    ...(wait ? ["-w"] : []),
    ...(wait && options.timeout ? ["--timeout", arg(options.timeout)] : []),
    ...(options.output ? ["-o", arg(options.output)] : []),
    ...(options.client ? ["--client", arg(options.client)] : []),
    ...(options.json ? ["-j"] : []),
  ].join(" ");
}

function withRunContext(error: unknown, view: RunView, options: ResumeOptions, initialLookup = false): SandBaseError {
  const resume = resumeCommand(view, options, initialLookup ? !!options.wait : true);
  const hint = initialLookup ? `Retry the lookup with \`${resume}\`.` :
    `The run ${view.run_id} was already started; resume with \`${resume}\` instead of running it again.`;
  if (error instanceof SandBaseError) return new SandBaseError(error.code, error.message, `${error.hint ? `${error.hint} ` : ""}${hint}`, error.status, view.run_id, error.freeModelTrace, error.upstreamTrace);
  return new SandBaseError("TOOL_ERROR", error instanceof Error ? error.message : "Unknown failure", hint, undefined, view.run_id);
}

/** One status read: sandbase_run_get for status/cost, then MCP tasks/result for the output of finished model runs. */
async function readRun(client: SandBaseMCPClient, runId: string, serviceId?: string): Promise<RunView> {
  const { data } = await client.tool("sandbase_run_get", { run_id: runId, ...(serviceId ? { service_id: serviceId } : {}) });
  const view: RunView = { run_id: runId, ...(serviceId ? { service_id: serviceId } : {}), status: String(data.status ?? "unknown"), ...(data.model ? { tool: String(data.model) } : {}), ...(data.cost !== undefined ? { cost: data.cost } : {}), ...(data.hints !== undefined ? { hints: data.hints } : {}) };
  if (data.output !== undefined && data.output !== null) view.output = data.output; else if (serviceId && (data.items !== undefined || data.result !== undefined)) view.output = data.items ?? data.result;
  if (data.error !== undefined && data.error !== null) view.error = data.error;
  if (!serviceId && phaseOf(view.status) !== "running" && !hasOutput(view)) {
    try {
      const result = await client.rpc("tasks/result", { taskId: runId }) as { task?: unknown };
      if (!result?.task) { const task = toolOutput(result).data; if (task.output !== undefined && task.output !== null) view.output = task.output; if (task.error !== undefined && task.error !== null && view.error === undefined) view.error = task.error; }
    } catch { /* older servers: status and cost are still accurate */ }
  }
  return view;
}

async function pollRun(client: SandBaseMCPClient, initial: RunView, timeoutSeconds: number, deps: Required<Pick<AgentDeps, "sleep" | "now">>): Promise<RunView> {
  if (!initial.run_id) return initial;
  const deadline = deps.now() + timeoutSeconds * 1000;
  let view = initial, delay = 1000, emptyCompletions = 0;
  for (;;) {
    const phase = phaseOf(view.status);
    // A completed media run reports no output while its files are transferred:
    // keep waiting for those until the timeout; other empty completions (e.g. no
    // stored output) settle after a few reads.
    const transferring = phase === "succeeded" && !hasOutput(view) && /still being transferred/i.test(JSON.stringify(view.hints ?? ""));
    if (phase === "failed" || (phase === "succeeded" && !transferring && (hasOutput(view) || emptyCompletions >= 3))) return view;
    if (phase === "succeeded" && !transferring) emptyCompletions++;
    if (deps.now() + delay > deadline) return { ...view, timed_out: true };
    await deps.sleep(delay); delay = Math.min(Math.round(delay * 1.5), 10_000);
    const next = await readRun(client, initial.run_id, initial.service_id);
    const tool = view.tool ?? next.tool;
    // Hints describe the latest state only; a stale "still in progress" must not survive completion.
    const { hints: _staleHints, ...rest } = view;
    view = { ...rest, ...next, ...(tool ? { tool } : {}) };
  }
}

function printRun(out: Output, view: RunView, options: ResumeOptions): void {
  const outputFile = options.output;
  const phase = phaseOf(view.status);
  const lines = [`Run: ${view.run_id ?? "(synchronous)"}${view.tool ? `  tool=${view.tool}` : ""}`, `Status: ${view.status}${view.timed_out ? " (still running when --timeout elapsed)" : ""}`];
  if (view.cost !== undefined && view.cost !== null && view.cost !== "") lines.push(`Cost: $${trimNumber(view.cost)}`);
  if (view.error !== undefined && view.error !== null) lines.push(`Error: ${typeof view.error === "string" ? view.error : JSON.stringify(view.error)}`);
  if (view.idempotency_key) lines.push(`Idempotency key: ${view.idempotency_key}  (reuse it with the same input when retrying this service run)`);
  if (view.cost === undefined && view.cost_status === "settling") lines.push(`Cost: settling (see \`${runner} runs list\` shortly)`);
  if (phase === "succeeded" && hasOutput(view)) {
    const files = generatedFiles(view.output);
    if (files.length) lines.push("Files:", ...files.map(url => `  ${url}`));
    if (outputFile) lines.push(`Saved output to ${outputFile}`);
    else { const text = typeof view.output === "string" ? view.output : JSON.stringify(view.output, null, 2); lines.push("Output:", text.length > 6000 ? `${text.slice(0, 6000)}\n…(truncated ${text.length - 6000} chars; rerun \`${view.run_id ? resumeCommand(view, { ...options, output: "result.json" }, false) : `${runner} runs get -r <run_id> -o result.json`}\` to save everything)` : text); }
  }
  if (phase === "running" && view.run_id) lines.push(`Next: ${resumeCommand(view, options, true)}   (poll every 5-10s; runs take 1-300s)`);
  if (phase === "succeeded" && !hasOutput(view) && view.run_id) lines.push(`Output is not available yet. Retry: ${resumeCommand(view, options, false)}`);
  out.print(lines.join("\n"));
  printHints(out, view.hints);
}

async function finishRun(out: Output, view: RunView, options: ResumeOptions): Promise<number> {
  const outputFile = options.output;
  const phase = phaseOf(view.status);
  const saved = !!outputFile && phase === "succeeded" && hasOutput(view);
  if (saved) await writeResult(outputFile!, view.output);
  if (out.json) {
    // With -o the output goes to disk only, so a large result never enters the agent's context.
    const value: Record<string, unknown> = { ...view };
    if (saved) { delete value.output; value.output_file = outputFile; }
    out.data(value);
  } else printRun(out, view, options);
  return phase === "failed" ? 1 : 0;
}

async function client(values: { client?: string | undefined }, env: NodeJS.ProcessEnv, fetchImpl?: FetchLike): Promise<SandBaseMCPClient> {
  const endpoint = await resolveEndpoint(values.client ? { client: values.client } : {}, env);
  return new SandBaseMCPClient(endpoint, fetchImpl, 120_000, env);
}

function parseDiscovery(argv: string[]) {
  let parsed;
  try {
    parsed = parse(argv, { query: { type: "string", short: "q" }, type: { type: "string", short: "t" }, vendor: { type: "string" }, limit: { type: "string", short: "l" } });
  } catch {
    throw new SandBaseError("USAGE", "Invalid discover arguments.", discoverUsage);
  }
  const { values, positionals } = parsed;
  const q = (values.query ?? positionals.join(" ")).trim();
  const limit = values.limit === undefined ? 10 : Number(values.limit);
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) throw new SandBaseError("USAGE", "--limit must be an integer between 1 and 100.", discoverUsage);
  if (!q && !values.type?.trim() && !values.vendor?.trim()) throw new SandBaseError("USAGE", "Enter a task or filter by type or vendor.", discoverUsage);
  const quotaOnly = /^(?:free +apis?|免费 *(?:api|接口|额度))$/i.test(q);
  if (quotaOnly && values.type && values.type !== "api") {
    throw new SandBaseError("USAGE", "Free API quota requires --type api.", "For free chat models, use https://sandbaseai.github.io/cli/catalog/#filters=type=llm&free=1");
  }
  return { q, limit, values, quotaOnly };
}

function isUpcoming(item: Record<string, unknown>): boolean {
  return item.status === "coming_soon" ||
    [item.tags, item.capability_tags].some(tags => Array.isArray(tags) && tags.includes("coming-soon"));
}

// Exact task names only. Never rewrite model IDs or free-form search terms.
const discoveryAliases = new Map<string, string>([
  ["网页搜索", "web search"], ["网络搜索", "web search"], ["联网搜索", "web search"],
  ["搜网页", "web search"], ["搜索网页", "web search"],
  ["文生图", "text-to-image"], ["图生图", "image-to-image"],
  ["文生视频", "text-to-video"], ["图生视频", "image-to-video"],
  ["录音转文字", "speech-to-text"], ["录音转文本", "speech-to-text"], ["录音转写", "speech-to-text"],
  ["语音转写", "speech-to-text"], ["语音转录", "speech-to-text"],
  ["音频转文本", "speech-to-text"], ["音频转文字", "speech-to-text"], ["语音转文本", "speech-to-text"],
  ["语音识别", "speech-to-text"], ["语音合成", "text-to-speech"],
  ["语音转文字", "speech-to-text"], ["文字转语音", "text-to-speech"],
]);

const quotaCatalog = "https://sandbaseai.github.io/cli/catalog/#filters=q=free+API";

function discoveryAlias(q: string): string | undefined {
  if (/^exa *(?:search|(?:网页|网络|联网)?搜索) *(?:apis?|接口)?$/i.test(q)) return "exa/search";
  if (/^(?:网页|网络|联网)搜索 *(?:apis?|接口)$/i.test(q)) return "web search";
  return discoveryAliases.get(q);
}

async function discover({ q, limit, values, quotaOnly, api }: ReturnType<typeof parseDiscovery> & { api: SandBaseMCPClient }, out: Output): Promise<number> {
  const filters = { ...(values.type ? { type: values.type } : {}), ...(values.vendor ? { vendor: values.vendor } : {}), limit };
  const lookup = (query: string) => api.tool("sandbase_discover", { ...(query ? { q: query } : {}), ...filters });
  // Live discovery has no quota filter. Check one bounded batch before applying the display limit.
  let { data } = quotaOnly
    ? await api.tool("sandbase_discover", { ...filters, type: "api", limit: 100 })
    : await lookup(q);
  const alias = discoveryAlias(q);
  if (alias && data.count === 0 && (data.data === null || (Array.isArray(data.data) && !data.data.length))
      && !hintLines(data.warnings).length && !data.error) {
    const retry = await lookup(alias);
    if (Array.isArray(retry.data.data) && retry.data.data.length) {
      data = retry.data;
      if (!out.json) out.print(`「${q}」没有直接匹配，以下是英文关键词“${alias}”的结果。`);
    }
  }
  let items = (Array.isArray(data.data) ? data.data : []) as Array<Record<string, unknown>>;
  if (quotaOnly) {
    const scanned = items.length;
    items = items.filter(item => !isUpcoming(item) &&
      dailyLimit((item.pricing as Record<string, unknown> | undefined)?.free_quota) !== undefined).slice(0, limit);
    const message = q.startsWith("免费")
      ? `本次检查了 ${scanned} 条实时 API 结果，仅展示支持共享额度的接口。用 ${runner} balance 查剩余次数，超额可能收费。`
      : `Checked ${scanned} live API results for shared quota eligibility. Check ${runner} balance first. Extra calls may be billed.`;
    const hints = [message, (q.startsWith("免费") ? "全部平台快照 " + quotaCatalog.replace("/cli/", "/cli/zh/") : "All vendors in the snapshot: " + quotaCatalog)];
    data = { ...data, count: items.length, data: items, hints, scanned };
    if (!items.length && !out.json) {
      out.print(q.startsWith("免费") ? "本批结果未找到适用额度的 API。" : "No eligible API in this batch.");
      printHints(out, hints, data.warnings);
      return 0;
    }
  }
  if (out.json) { out.data(data); return 0; }
  if (!items.length) {
    out.print(q ? `No tools matched "${q}". Try fewer words or remove filters.` : "No tools matched these filters. Try a task such as web search.");
    printHints(out, data.hints, data.warnings);
    out.print(discoveryHint(q, values.type, false, values.vendor));
    return 0;
  }
  const rows = items.map(item => [String(item.tool_name ?? item.name ?? item.id ?? ""), String(item.category ?? item.type ?? ""), String(item.vendor ?? item.vendor_slug ?? ""), isUpcoming(item) ? "Coming soon" : formatPrice(item.pricing), truncate(String(item.description ?? ""), 60)]);
  out.print([`Found ${items.length} tool${items.length === 1 ? "" : "s"}${q ? ` for "${q}"` : ""}:`, "", table(["TOOL", "TYPE", "VENDOR", "PRICE", "DESCRIPTION"], rows), "", items.some(isUpcoming) ? "Next: sandbase inspect <TOOL>   (check availability before running)" : "Next: sandbase inspect <TOOL>   (input schema, exact price, and a ready-to-run command)"].join("\n"));
  printHints(out, data.hints, data.warnings);
  return 0;
}

/** Resolve a root-level local $ref (#/components/schemas/X, #/$defs/X, #/definitions/X) so agents see real fields. */
export function resolveSchema(schema: unknown): Record<string, unknown> {
  let current = (schema && typeof schema === "object" ? schema : {}) as Record<string, unknown>;
  const root = current;
  for (let depth = 0; depth < 5 && typeof current.$ref === "string"; depth++) {
    const path = (current.$ref as string).replace(/^#\//, "").split("/").map(part => part.replace(/~1/g, "/").replace(/~0/g, "~"));
    if (!(current.$ref as string).startsWith("#/")) break;
    let target: unknown = root;
    for (const part of path) target = target && typeof target === "object" ? (target as Record<string, unknown>)[part] : undefined;
    if (!target || typeof target !== "object") break;
    current = target as Record<string, unknown>;
  }
  return current;
}

function schemaRows(schema: unknown): { rows: string[][]; example: Record<string, unknown> } {
  const value = resolveSchema(schema) as { properties?: Record<string, Record<string, unknown>>; required?: string[] };
  const required = new Set(Array.isArray(value.required) ? value.required : []);
  const rows: string[][] = [], example: Record<string, unknown> = {};
  for (const [name, prop] of Object.entries(value.properties || {})) {
    const type = Array.isArray(prop.type) ? prop.type.join("|") : String(prop.type ?? (prop.enum ? "enum" : "any"));
    const extras = [prop.enum ? `one of: ${(prop.enum as unknown[]).join(", ")}` : "", prop.default !== undefined ? `default: ${JSON.stringify(prop.default)}` : ""].filter(Boolean).join("; ");
    rows.push([name, type, required.has(name) ? "yes" : "", truncate([String(prop.description ?? ""), extras].filter(Boolean).join(" — "), 90)]);
    if (required.has(name)) example[name] = prop.example ?? prop.default ?? (Array.isArray(prop.enum) ? prop.enum[0] : type === "integer" || type === "number" ? 1 : type === "boolean" ? true : type === "array" ? [] : `<${name}>`);
  }
  return { rows, example };
}

const catalogHint = "Browse IDs and snapshot prices without signing in at https://sandbaseai.github.io/cli/catalog/";

// Build guest links from public presets only. Never interpolate raw search or vendor strings.
const catalogVendors = ["exa", "bing", "google", "baidu", "brave", "wechat-mp", "wechat-channels",
  "alibaba", "openai", "deepseek",
  "app-store", "bilibili", "bing-maps", "douyin", "duckduckgo", "fred", "google-play", "instagram",
  "kuaishou", "lemon8", "pipixia", "polymarket", "reddit", "semrush", "telegram", "threads", "tiktok",
  "toutiao", "twitter", "weibo", "xigua", "yelp", "youtube", "zhihu", "zillow"];
const catalogTasks = [
  "必应以图搜图", "谷歌识图", "公众号文章搜索", "视频号账号搜索", "视频号评论",
  "Bing reverse image search", "Google Lens", "WeChat MP article search",
  "WeChat Channels account search", "WeChat Channels video comments",
];

const catalogTaskTypes = new Map([
  ["web-search", "api"], ["text-to-image", "image"], ["image-to-image", "image"],
  ["text-to-video", "video"], ["image-to-video", "video"],
  ["speech-to-text", "audio"], ["text-to-speech", "audio"],
]);

function discoveryHint(q: string, type?: string, quotaOnly = false, vendor?: string): string {
  const zh = /\p{Script=Han}/u.test(q);
  const preset = catalogVendors.find(name => name === vendor?.trim().toLowerCase());
  const omitted = vendor && !preset
    ? (zh ? "链接未包含厂商筛选。" : "Vendor filter omitted from this link. ") : "";
  if (quotaOnly) {
    const url = quotaCatalog + (preset ? "+vendor%3A" + preset : "");
    return omitted + (zh ? "免登录查看支持共享额度的接口 " + url.replace("/cli/", "/cli/zh/")
      : "Browse quota-eligible APIs without signing in at " + url);
  }
  const base = zh ? "免登录查看型号及价格快照 https://sandbaseai.github.io/cli/zh/catalog/" : catalogHint;
  const normalized = (discoveryAlias(q) ?? q).toLowerCase().replace(/ +/g, "-");
  const tag = ["audio-to-text", "speech-recognition", "audio-transcription", "transcribe-recording", "recording-transcription"].includes(normalized)
    ? "speech-to-text" : [...catalogTaskTypes.keys()].find(name => name === normalized);
  const task = catalogTasks.find(name => name.toLowerCase() === q.toLowerCase());
  const filters = new URLSearchParams();
  if (task && (!type || type === "api")) filters.set("q", task);
  if (tag && (!type || type === catalogTaskTypes.get(tag))) filters.set("q", tag);
  if (normalized === "exa/search" && (!type || type === "api")) filters.set("q", "exa/search");
  const missingQuery = q && !filters.has("q");
  if (preset) filters.set("q", [filters.get("q"), "vendor:" + preset].filter(Boolean).join(" "));
  if (type && ["llm", "api", "embedding", "image", "audio", "video"].includes(type)) filters.set("type", type);
  const notice = missingQuery ? (zh ? "链接未包含搜索词。" : "Search text omitted from this link. ") : "";
  return omitted + notice + (filters.toString() ? base + "#filters=" + filters : base);
}

const discoverUsage = `Usage: sandbase discover [QUERY] [-q <text>] [-t <type>] [--vendor <slug>] [-l <limit>] [-j] [--client <client>]

Alias: sandbase search [QUERY] with the same options.
Search live models and APIs after signing in. Use a short task in English or Chinese.
If a known Chinese task returns no matches, retry once in English with the same filters.
  sandbase discover "web search" -t api
  sandbase discover -q "文生图" -l 5
  sandbase discover --vendor exa --json
  sandbase search "free API"  (filter up to 100 live results by shared quota eligibility)

Use --type for llm, api, multimodal, embedding or service.
Set --limit from 1 to 100 (default 10). Use --query instead of a positional query.
Next: sandbase inspect exa/search
${catalogHint}`;
const inspectUsage = `Usage: sandbase inspect <model_id|tool_name> [-j] [--client <client>]
       sandbase inspect --name <model_id|tool_name>

Check current pricing and inputs without running the model. Sign in first for live data.
  sandbase inspect exa/search
  sandbase inspect deepseek/deepseek-v4.1-flash:free --json

Keep any :free suffix. Use -n or --name instead of a positional ID.
${catalogHint}`;

function parseInspection(argv: string[]) {
  let parsed;
  try {
    parsed = parseArgs({ args: argv, options: { ...commonOptions, name: { type: "string", short: "n", multiple: true } }, allowPositionals: true });
  } catch {
    throw new SandBaseError("USAGE", "Invalid inspect arguments.", inspectUsage);
  }
  const names = [...parsed.positionals, ...(parsed.values.name ?? [])];
  let name = names[0]?.trim();
  if (!name || names.length !== 1) throw new SandBaseError("USAGE", "Pass exactly one model ID or tool name.", inspectUsage);
  // Shell quoting is normally removed, but copied Markdown and localized quotes survive.
  if (['``', '""', "''", "“”", "‘’", "「」"].includes(name.charAt(0) + name.slice(-1))) {
    name = name.slice(1, -1);
    if (!/^(?:[a-zA-Z0-9][a-zA-Z0-9._:-]*(?:\/[a-zA-Z0-9._:-]+)+|sandbase_[a-z0-9]+(?:_[a-z0-9]+)*)$/.test(name)) {
      throw new SandBaseError("USAGE", "Copy only the model ID or MCP tool name.", inspectUsage);
    }
  }
  if (/^(?:MODEL_ID|<model_id(?:\|tool_name)?>)$/i.test(name) || /^https?:\/\//i.test(name)) {
    throw new SandBaseError("USAGE", "Replace the placeholder or link with a model ID such as exa/search.", inspectUsage);
  }
  return { name, values: parsed.values };
}

async function inspect({ name, api }: { name: string; api: SandBaseMCPClient }, out: Output): Promise<number> {
  const { data } = await api.tool("sandbase_inspect", { name });
  const tool = String(data.tool_name ?? data.name ?? name);
  if (isUpcoming(data)) {
    if (out.json) {
      const { cli: _cli, example_arguments: _example, ...listing } = data;
      out.data({ ...listing, status: "coming_soon" });
    } else {
      out.print([tool, "Coming soon. This listing cannot be called yet.", String(data.description ?? "").trim()].filter(Boolean).join("\n"));
    }
    return 0;
  }
  const rawSchema = data.inputSchema ?? data.input_schema;
  const { rows, example } = schemaRows(rawSchema);
  if (out.json) {
    const resolved = resolveSchema(rawSchema);
    out.data({ ...data, ...(resolved !== rawSchema ? { inputSchema: resolved } : {}), example_arguments: example, cli: `sandbase run ${tool} -i ${shellQuote(JSON.stringify(example))}` });
    return 0;
  }
  const pricing = (data.pricing || {}) as Record<string, unknown>;
  const priceLine = [formatPrice(pricing), typeof pricing.formula === "string" && pricing.formula ? `formula: ${pricing.formula}` : ""].filter(Boolean).join("  ");
  const meta = [data.model, data.category ?? data.type, data.vendor].filter(Boolean).join(" · ");
  const lines = [`${tool}${meta ? `  (${meta})` : ""}`, String(data.description ?? "").trim(), "", `Price: ${priceLine}`];
  const limit = dailyLimit(pricing.free_quota);
  if (limit !== undefined) {
    lines.push(`Free data API quota: ${limit} calls/day shared across the organization. Check remaining calls with ${runner} balance.`);
  }
  lines.push("", rows.length ? `Input (send as JSON with -i):\n${table(["FIELD", "TYPE", "REQUIRED", "DESCRIPTION"], rows)}` : "Input: no parameters.");
  lines.push("", "Run:", `  sandbase run ${tool} -i ${shellQuote(JSON.stringify(example))}${/video|image|audio|music|speech/i.test(`${data.category ?? ""} ${data.description ?? ""} ${tool}`) ? " -w -o result.json" : ""}`);
  lines.push(`MCP: sandbase_run ${JSON.stringify({ name: tool, arguments: example })}`);
  out.print(lines.join("\n"));
  printHints(out, data.hints, data.notes);
  return 0;
}

async function run(argv: string[], out: Output, env: NodeJS.ProcessEnv, deps: Required<Pick<AgentDeps, "sleep" | "now">>, fetchImpl?: FetchLike): Promise<number> {
  const { values, positionals } = parse(argv, { input: { type: "string", short: "i" }, file: { type: "string", short: "f" }, wait: { type: "boolean", short: "w" }, timeout: { type: "string" }, output: { type: "string", short: "o" } });
  const name = (positionals[0] ?? "").trim();
  if (!name) throw new SandBaseError("USAGE", "Pass the tool name to run.", "Example: sandbase run sandbase_twitter_web_search_timeline -i '{\"keyword\":\"AI agents\"}'");
  if (values.input && values.file) throw new SandBaseError("USAGE", "Use either -i or -f, not both.");
  const timeout = positiveSeconds(values.timeout, 300);
  let args: Record<string, unknown> = {};
  if (values.input) args = parseJsonObject(values.input, "--input");
  if (values.file) { let text: string; try { text = await readFile(values.file, "utf8"); } catch { throw new SandBaseError("USAGE", `Cannot read input file ${values.file}.`); } args = parseJsonObject(text, "--file"); }
  const generatedKey = name.startsWith("svc_") && typeof args.idempotency_key !== "string" ? `cli-${deps.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}` : undefined;
  if (generatedKey) args = { ...args, idempotency_key: generatedKey };
  await assertWritableOutput(values.output);
  const api = await client(values, env, fetchImpl);
  let view: RunView;
  try {
    const { data } = await api.tool("sandbase_run", { name, arguments: args });
    view = runViewFromRun(data, name);
  } catch (error) {
    // A run that started and then failed is a result (exit 1), not a transport error.
    if (error instanceof SandBaseError && error.code === "RUN_FAILED") return finishRun(out, { ...(error.runId ? { run_id: error.runId } : {}), tool: name, status: "failed", error: error.message, ...(error.hint ? { hints: [error.hint] } : {}) }, values);
    throw error;
  }
  if (name.startsWith("svc_") && !view.service_id) view.service_id = name;
  if (typeof args.idempotency_key === "string" && view.service_id) view.idempotency_key = args.idempotency_key;
  if (!view.run_id) return finishRun(out, view, values);
  try {
    if (values.wait && phaseOf(view.status) === "running") {
      // stderr, also in -j mode: an agent whose shell times out still sees the run id to resume.
      out.progress(`Run ${view.run_id} started; waiting for the result (up to ${timeout}s). If interrupted, resume with: ${resumeCommand(view, values, true)}`);
      view = await pollRun(api, view, timeout, deps);
    }
    else if (phaseOf(view.status) !== "running" && view.cost === undefined && !view.service_id) {
      try { const { data: detail } = await api.tool("sandbase_run_get", { run_id: view.run_id }); if (detail.cost !== undefined) view.cost = detail.cost; } catch { /* cost is informational */ }
    }
    return await finishRun(out, view, values);
  } catch (error) { throw withRunContext(error, view, values); }
}

const runsUsage = `sandbase runs list [-l 10] [--model <model>] [--service <svc_id>] [-j]
sandbase runs get <run_id> [--service <svc_id>] [-w] [--timeout 300] [-o result.json] [-j]

Find an existing run, then check its status without submitting it again.
  sandbase runs list
  sandbase runs get pred_abc123
  sandbase runs get -r pred_abc123 -w -o result.json

Replace pred_abc123 with your run ID. Use -r, --run or --id instead of a positional ID.
Use -w to wait for output. --timeout limits waiting in seconds and leaves the run active.
Use --client <client> to select a connected client and -j for JSON.`;

async function runs(argv: string[], out: Output, env: NodeJS.ProcessEnv, deps: Required<Pick<AgentDeps, "sleep" | "now">>, fetchImpl?: FetchLike): Promise<number> {
  const [sub, ...rest] = argv;
  if (sub === "get") {
    const { values, positionals } = parse(rest, {
      run: { type: "string", short: "r", multiple: true },
      id: { type: "string", multiple: true },
      service: { type: "string" },
      wait: { type: "boolean", short: "w" },
      timeout: { type: "string" },
      output: { type: "string", short: "o" },
    }, runsUsage);
    const ids = [...positionals, ...(values.run ?? []), ...(values.id ?? [])];
    const runId = ids[0]?.trim();
    if (ids.length !== 1 || !runId || /^(?:<run_id>|RUN_ID)$/i.test(runId)) {
      throw new SandBaseError("USAGE", "Pass exactly one real run ID. Find it with sandbase runs list.", runsUsage);
    }
    const timeout = positiveSeconds(values.timeout, 300);
    await assertWritableOutput(values.output);
    const api = await client(values, env, fetchImpl);
    let view: RunView;
    try { view = await readRun(api, runId, values.service); }
    catch (error) {
      throw withRunContext(error, { run_id: runId, ...(values.service ? { service_id: values.service } : {}), status: "unknown" }, values, true);
    }
    try {
      if (values.wait) view = await pollRun(api, view, timeout, deps);
      return await finishRun(out, view, values);
    } catch (error) { throw withRunContext(error, view, values); }
  }
  if (sub === "list") {
    const { values, positionals } = parse(rest, { limit: { type: "string", short: "l" }, model: { type: "string" }, service: { type: "string" } }, runsUsage);
    if (positionals.length) throw new SandBaseError("USAGE", "Use sandbase runs get <run_id> to check one run.", runsUsage);
    const limit = values.limit === undefined ? 10 : Number(values.limit);
    if (!Number.isInteger(limit) || limit < 1 || limit > 50) throw new SandBaseError("USAGE", "--limit must be an integer between 1 and 50.");
    const api = await client(values, env, fetchImpl);
    const { data } = await api.tool("sandbase_runs", { limit, ...(values.model ? { model: values.model } : {}), ...(values.service ? { service_id: values.service } : {}) });
    if (out.json) { out.data(data); return 0; }
    const items = (Array.isArray(data.runs) ? data.runs : Array.isArray(data.data) ? data.data : Array.isArray(data.items) ? data.items : []) as Array<Record<string, unknown>>;
    if (!items.length) { out.print("No runs yet."); return 0; }
    out.print(table(["RUN", "MODEL", "STATUS", "COST", "CREATED"], items.map(item => [String(item.id ?? item.run_id ?? ""), String(item.model ?? item.service_id ?? ""), String(item.status ?? ""), item.cost === undefined ? "" : `$${trimNumber(item.cost)}`, String(item.created_at ?? "")])));
    return 0;
  }
  throw new SandBaseError("USAGE", "Use `sandbase runs get -r <run_id>` or `sandbase runs list`.", runsUsage);
}

// What /v1/upload accepts, by extension. Server limits are 20/50/500 MB; video is
// capped at 100 MB here because the API sits behind Cloudflare's request-body limit.
const MB = 1024 * 1024;
const uploadTypes: Record<string, { mime: string; kind: "image" | "audio" | "video"; max: number }> = {
  ".jpg": { mime: "image/jpeg", kind: "image", max: 20 * MB }, ".jpeg": { mime: "image/jpeg", kind: "image", max: 20 * MB }, ".png": { mime: "image/png", kind: "image", max: 20 * MB }, ".webp": { mime: "image/webp", kind: "image", max: 20 * MB }, ".gif": { mime: "image/gif", kind: "image", max: 20 * MB },
  ".mp3": { mime: "audio/mpeg", kind: "audio", max: 50 * MB }, ".m4a": { mime: "audio/mp4", kind: "audio", max: 50 * MB }, ".wav": { mime: "audio/wav", kind: "audio", max: 50 * MB }, ".ogg": { mime: "audio/ogg", kind: "audio", max: 50 * MB }, ".aac": { mime: "audio/aac", kind: "audio", max: 50 * MB }, ".flac": { mime: "audio/flac", kind: "audio", max: 50 * MB },
  ".mp4": { mime: "video/mp4", kind: "video", max: 100 * MB }, ".mov": { mime: "video/quicktime", kind: "video", max: 100 * MB }, ".webm": { mime: "video/webm", kind: "video", max: 100 * MB },
};
export function uploadUrlFor(mcpUrl: string): string { const url = new URL(mcpUrl); url.pathname = url.pathname.replace(/\/mcp$/, "/upload"); url.search = ""; return url.href; }

async function upload(argv: string[], out: Output, env: NodeJS.ProcessEnv, fetchImpl?: FetchLike): Promise<number> {
  const { values, positionals } = parse(argv, { file: { type: "string", short: "f" } });
  const path = (values.file ?? positionals[0] ?? "").trim();
  if (!path) throw new SandBaseError("USAGE", "Pass the local file to upload.", "Example: sandbase upload ./photo.png");
  const type = uploadTypes[extname(path).toLowerCase()];
  if (!type) throw new SandBaseError("USAGE", `Cannot upload ${basename(path)}: only images (jpg, png, webp, gif), audio (mp3, m4a, wav, ogg, aac, flac) and video (mp4, mov, webm) are accepted.`);
  let size: number;
  try { const info = await stat(path); if (!info.isFile()) throw new Error("not a file"); size = info.size; }
  catch { throw new SandBaseError("USAGE", `Cannot read ${path}: it does not exist or is not a file.`); }
  if (size > type.max) throw new SandBaseError("USAGE", `${basename(path)} is ${Math.ceil(size / MB)} MB; the ${type.kind} limit is ${type.max / MB} MB.`, type.kind === "video" ? "Trim or compress the video, or pass a URL where it is already hosted." : "Compress the file, or pass a URL where it is already hosted.");
  const endpoint = await resolveEndpoint(values.client ? { client: values.client } : {}, env);
  const target = uploadUrlFor(endpoint.url);
  const host = new URL(target).host;
  const form = new FormData();
  form.append("file", new Blob([await readFile(path)], { type: type.mime }), basename(path));
  let response;
  try {
    response = await (fetchImpl ?? (globalThis.fetch as unknown as FetchLike))(target, { method: "POST", headers: { authorization: `Bearer ${endpoint.credential}`, "x-sandbase-client": "cli" }, body: form, signal: AbortSignal.timeout(600_000) });
  } catch (error) { throw new SandBaseError("NETWORK", `Upload to ${host} failed (${describeNetworkFailure(error)}).`, "Check the network, then retry; nothing is billed for uploads."); }
  const text = await response.text();
  if (response.status === 403 && /insufficient_scope/.test(text)) throw new SandBaseError("FORBIDDEN", `This sign-in cannot upload files on ${host} yet (403).`, `Ask the user for a full API key from ${keysUrl(env)} and run the upload with SANDBASE_API_KEY set (never paste the key into chat).`, 403);
  if (response.status === 404) throw new SandBaseError("NOT_FOUND", `${host} does not accept file uploads (404).`, "Pass a URL where the file is already hosted instead.", 404);
  if (!response.ok) throw httpError(response.status, text, host, env);
  let data: Record<string, unknown>;
  try { data = JSON.parse(text) as Record<string, unknown>; } catch { data = {}; }
  const inner = (data.data && typeof data.data === "object" ? data.data : data) as Record<string, unknown>;
  if (typeof inner.url !== "string" || !inner.url) throw new SandBaseError("INVALID_RESPONSE", `Expected an uploaded file URL from ${host}.`, "Retry once; run `sandbase doctor` if it persists.");
  if (out.json) { out.data(inner); return 0; }
  out.print([`Uploaded ${basename(path)} (${inner.type ?? type.mime}, ${Math.max(1, Math.round(size / 1024))} KB)`, `URL: ${inner.url}`, ...(inner.duration_seconds ? [`Duration: ${trimNumber(inner.duration_seconds)}s`] : []), "", "Pass this URL to the tool's image/audio/video URL field. Anyone with the URL can read the file."].join("\n"));
  return 0;
}

const balanceUsage = `Usage: sandbase balance [--json] [--client <client>]

Check your balance and shared data API allowance after signing in.
Use --json for free_api_quota.remaining, daily_limit and resets_at when available.
Check eligibility with sandbase inspect exa/search. Free chat limits are separate.
https://sandbaseai.github.io/cli/api-quota/`;

function dailyLimit(quota: unknown): number | undefined {
  const limit = (quota as { daily_limit?: unknown } | null)?.daily_limit;
  return typeof limit === "number" && Number.isSafeInteger(limit) && limit > 0 ? limit : undefined;
}

async function balance(argv: string[], out: Output, env: NodeJS.ProcessEnv, fetchImpl?: FetchLike): Promise<number> {
  const { values } = parse(argv, {});
  const api = await client(values, env, fetchImpl);
  const { data } = await api.tool("sandbase_account", {});
  if (out.json) { out.data(data); return 0; }
  out.print(`Balance: $${trimNumber(data.balance ?? "?")} ${String(data.currency ?? "USD")}${data.credit_limit ? `  (credit limit $${trimNumber(data.credit_limit)})` : ""}`);
  const quota = data.free_api_quota as Record<string, unknown> | undefined;
  const limit = dailyLimit(quota);
  if (quota && limit !== undefined) {
    const left = quota.remaining;
    const remaining = typeof left === "number" && Number.isSafeInteger(left) && left >= 0 && left <= limit ? left : undefined;
    const count = remaining === undefined ? `remaining unknown (daily limit: ${limit})` : `${remaining} of ${limit} calls remaining`;
    const reset = typeof quota.resets_at === "string" && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:Z|[+-]\d\d:\d\d)$/.test(quota.resets_at)
      ? ` · resets ${quota.resets_at}` : "";
    out.print(`Free data API quota (organization): ${count}${reset}`);
    if (remaining === 0) out.print("Further data API calls may be billed. Wait for the reset to avoid charges.");
  }
  printHints(out, data.hints);
  return 0;
}

/** Shows at most a quarter of the key (capped at 6 chars) so short keys are not mostly revealed. */
export function maskKey(key: string): string {
  const visible = Math.min(6, Math.floor(key.length / 4));
  return visible >= 2 ? `${key.slice(0, Math.ceil(visible / 2) + 1)}…${key.slice(-Math.floor(visible / 2))}` : "…";
}
async function readStdin(): Promise<string> {
  if (process.stdin.isTTY) return "";
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  return Buffer.concat(chunks).toString("utf8");
}

async function keys(argv: string[], out: Output, env: NodeJS.ProcessEnv, deps: Pick<AgentDeps, "stdin">): Promise<number> {
  const [sub, ...rest] = argv;
  if (sub === "add") {
    const { values } = parse(rest, { key: { type: "string", short: "k" }, url: { type: "string" } });
    // `-k -` (or no -k with piped stdin) keeps the key out of shell history, `ps`, and agent transcripts.
    const key = (values.key === "-" || (values.key === undefined && deps.stdin) ? await (deps.stdin ?? readStdin)() : values.key ?? "").trim();
    if (!key) throw new SandBaseError("USAGE", `Pass the API key on stdin (\`${runner} keys add -k -\`) or with -k.`, `Create one at ${keysUrl(env)}. Never paste API keys into an AI chat.`);
    normalizeApiKey(key);
    if (values.url && !validMcpUrl(values.url)) throw new SandBaseError("USAGE", "--url must be an http(s) URL ending in /v1/mcp.");
    await atomicWrite(keyFilePath(env), JSON.stringify({ key, ...(values.url ? { mcpUrl: values.url } : {}), addedAt: new Date().toISOString() }, null, 2) + "\n", 0o600);
    const masked = maskKey(key);
    if (out.json) out.data({ saved: true, key: masked, path: keyFilePath(env) }); else out.print(`Saved API key ${masked} to ${keyFilePath(env)} (mode 600). Verify with: ${runner} balance`);
    return 0;
  }
  if (sub === "list") {
    parse(rest, {});
    const stored = await readStoredKey(env);
    const entries = [...(env.SANDBASE_API_KEY ? [{ source: "env:SANDBASE_API_KEY", key: maskKey(normalizeApiKey(env.SANDBASE_API_KEY)), active: true }] : []), ...(stored ? [{ source: "keys", key: maskKey(normalizeApiKey(stored.key)), active: !env.SANDBASE_API_KEY }] : [])];
    if (out.json) { out.data({ keys: entries }); return 0; }
    out.print(entries.length ? table(["SOURCE", "KEY", "ACTIVE"], entries.map(entry => [entry.source, entry.key, entry.active ? "yes" : ""])) : `No API key stored. Connected clients from \`${CONNECT_COMMAND}\` are used automatically.`);
    return 0;
  }
  if (sub === "remove") {
    parse(rest, {});
    await rm(keyFilePath(env), { force: true });
    if (out.json) out.data({ removed: true }); else out.print("Removed the stored API key.");
    return 0;
  }
  throw new SandBaseError("USAGE", `Use \`${runner} keys add -k -\`, \`${runner} keys list\`, or \`${runner} keys remove\`.`);
}

export async function runAgentCommand(command: AgentCommand, argv: string[], deps: AgentDeps = {}): Promise<number> {
  if (command === "search") command = "discover";
  const env = deps.env || process.env;
  const json = argv.includes("-j") || argv.includes("--json");
  const out = new Output(json, deps.out || (text => process.stdout.write(`${text}\n`)), deps.err || (text => process.stderr.write(`${text}\n`)));
  const timing = { sleep: deps.sleep || (ms => new Promise<void>(resolve => setTimeout(resolve, ms))), now: deps.now || Date.now };
  if (argv.includes("-h") || argv.includes("--help")) { out.print(command === "inspect" ? inspectUsage : command === "discover" ? discoverUsage : command === "balance" ? balanceUsage : command === "runs" ? runsUsage : agentUsage); return 0; }
  let code: number;
  let hint = catalogHint;
  try {
    const filters = command === "discover" ? parseDiscovery(argv) : undefined;
    if (filters) hint = discoveryHint(filters.q, filters.values.type, filters.quotaOnly, filters.values.vendor);
    const discovery = filters ? { ...filters, api: await client(filters.values, env, deps.fetchImpl) } : undefined;
    const target = command === "inspect" ? parseInspection(argv) : undefined;
    // Only the public examples in --help may appear in a guest link.
    if (target?.name === "exa/search" || target?.name === "deepseek/deepseek-v4.1-flash:free") {
      hint += "#filters=q=" + encodeURIComponent(target.name);
    }
    const inspection = target ? { name: target.name, api: await client(target.values, env, deps.fetchImpl) } : undefined;
    const pendingNotice = command === "keys" ? Promise.resolve(undefined) : updateNotice(env);
    const notice = async () => { const text = await Promise.race([pendingNotice, new Promise<undefined>(resolve => setTimeout(() => resolve(undefined), 2500).unref())]); if (text) out.notice(text); };
    if (json) await notice();
    code = discovery ? await discover(discovery, out)
      : inspection ? await inspect(inspection, out)
      : command === "run" ? await run(argv, out, env, timing, deps.fetchImpl)
      : command === "runs" ? await runs(argv, out, env, timing, deps.fetchImpl)
      : command === "upload" ? await upload(argv, out, env, deps.fetchImpl)
      : command === "balance" ? await balance(argv, out, env, deps.fetchImpl)
      : await keys(argv, out, env, deps);
    if (!json) await notice();
  } catch (error) {
    const failure = error instanceof SandBaseError ? error : new SandBaseError("TOOL_ERROR", (error instanceof Error ? error.message : "Unknown failure").replace(/(?:sk|cln)-[A-Za-z0-9_-]+/g, "[REDACTED]"));
    if ((command === "inspect" || command === "discover") && ["AUTH_REQUIRED", "NOT_FOUND"].includes(failure.code)) {
      out.error(new SandBaseError(failure.code, failure.message, [failure.hint, hint].filter(Boolean).join(" "), failure.status, failure.runId));
    } else out.error(failure);
    code = failure.code === "USAGE" ? 2 : 1;
  }
  return code;
}
