// Agent-facing SandBase client: one JSON-RPC-over-HTTP path to the public MCP
// endpoint, shared by the discover/inspect/run/runs/balance commands and by
// `sandbase doctor`. Every failure becomes a SandBaseError carrying a stable
// code plus a concrete next step, so an agent reading the output knows what to
// do instead of giving up.
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { catalogRunner } from "../catalog.js";
import { sandbaseHome } from "../paths.js";
import { clients, type Client, type CredentialRecord } from "../types.js";

export const runner = catalogRunner();
export const DEFAULT_MCP_URL = "https://api.sandbase.ai/v1/mcp";
export const UNREACHABLE_HINT = `Check this machine's network, proxy, or VPN, then run \`${runner} doctor\` and retry.`;

export type ErrorCode =
  | "AUTH_REQUIRED" | "AUTH_FAILED" | "INSUFFICIENT_BALANCE" | "SPENDING_LIMIT" | "FORBIDDEN" | "NOT_FOUND" | "RATE_LIMITED"
  | "INVALID_INPUT" | "NETWORK" | "UPSTREAM" | "RUN_FAILED" | "INVALID_RESPONSE" | "TOOL_ERROR" | "USAGE";

export class SandBaseError extends Error {
  constructor(readonly code: ErrorCode, message: string, readonly hint?: string, readonly status?: number, readonly runId?: string,
    readonly freeModelTrace?: { utc: string; request_id?: string },
    readonly upstreamTrace?: { utc: string; request_id?: string }) { super(message); this.name = "SandBaseError"; }
}

export function webUrl(env = process.env): string { return (env.SANDBASE_WEB_URL || "https://www.sandbase.ai").replace(/\/+$/, ""); }
export function billingUrl(env = process.env): string { return `${webUrl(env)}/console/billing/credits`; }
export function keysUrl(env = process.env): string { return `${webUrl(env)}/console/keys`; }
export const CONNECT_COMMAND = `${runner} connect`;
export function spendingLimitHint(env = process.env): string { return `Stop and tell the user: this key's spending limit is reached. Topping up does not lift it; they can raise or remove the limit at ${keysUrl(env)}, then retry.`; }

export function validMcpUrl(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) && !url.username && !url.password && !url.hash && url.pathname === "/v1/mcp" ? url.href : undefined;
  } catch { return undefined; }
}

export interface Endpoint { credential: string; url: string; source: string }
export function normalizeApiKey(value: string): string {
  const key = value.trim();
  if (!/^[!-~]+$/.test(key)) {
    throw new SandBaseError("USAGE", "Invalid API key. Provide only the key on one line without spaces or a Bearer prefix.",
      `Check SANDBASE_API_KEY or replace the saved key with \`${runner} keys add -k -\`.`);
  }
  return key;
}

export interface StoredKey { key: string; mcpUrl?: string; addedAt: string }
export function keyFilePath(env = process.env): string { return join(sandbaseHome(env), "cli-key.json"); }
export async function readStoredKey(env = process.env): Promise<StoredKey | undefined> {
  try { const value = JSON.parse(await readFile(keyFilePath(env), "utf8")) as StoredKey; return typeof value?.key === "string" && value.key ? value : undefined; }
  catch { return undefined; }
}
async function readCredentials(env: NodeJS.ProcessEnv): Promise<Partial<Record<Client, CredentialRecord>>> {
  try { const value: unknown = JSON.parse(await readFile(join(sandbaseHome(env), "credentials.json"), "utf8")); return value && typeof value === "object" && !Array.isArray(value) ? value as Partial<Record<Client, CredentialRecord>> : {}; }
  catch { return {}; }
}
function usable(record: CredentialRecord | undefined, client: Client): record is CredentialRecord { return !!record && record.client === client && typeof record.credential === "string" && !!record.credential && !!validMcpUrl(record.mcpUrl); }

/**
 * Credential precedence: SANDBASE_API_KEY → `sandbase keys add` → the record of
 * --client / SANDBASE_CLIENT → any connected client record. Connected client
 * records are the browser sign-in result, so most users never paste a key.
 */
export async function resolveEndpoint(options: { client?: string } = {}, env = process.env): Promise<Endpoint> {
  const override = env.SANDBASE_MCP_URL ? validMcpUrl(env.SANDBASE_MCP_URL) : undefined;
  if (env.SANDBASE_MCP_URL && !override) throw new SandBaseError("USAGE", "SANDBASE_MCP_URL must be an http(s) URL ending in /v1/mcp.");
  if (env.SANDBASE_API_KEY) return { credential: normalizeApiKey(env.SANDBASE_API_KEY), url: override || DEFAULT_MCP_URL, source: "env:SANDBASE_API_KEY" };
  const wanted = options.client || env.SANDBASE_CLIENT;
  if (!wanted) {
    const stored = await readStoredKey(env);
    if (stored) return { credential: normalizeApiKey(stored.key), url: override || validMcpUrl(stored.mcpUrl) || DEFAULT_MCP_URL, source: "keys" };
  }
  const records = await readCredentials(env);
  if (wanted) {
    const record = records[wanted as Client];
    if (!usable(record, wanted as Client)) throw new SandBaseError("AUTH_REQUIRED", `No SandBase credential is stored for client "${wanted}".`, `Run \`${CONNECT_COMMAND} --client ${wanted}\`, or omit --client to use any connected client.`);
    return { credential: record.credential, url: override || validMcpUrl(record.mcpUrl) || DEFAULT_MCP_URL, source: `client:${wanted}` };
  }
  for (const client of clients) {
    const record = records[client];
    if (usable(record, client)) return { credential: record.credential, url: override || validMcpUrl(record.mcpUrl) || DEFAULT_MCP_URL, source: `client:${client}` };
  }
  throw new SandBaseError("AUTH_REQUIRED", "No SandBase credential found on this machine.", `Run \`${CONNECT_COMMAND}\` (browser sign-in, nothing to paste), or create an API key at ${keysUrl(env)} and pipe it to \`${runner} keys add -k -\` (or set SANDBASE_API_KEY).`);
}

/** True when the request provably never reached the server, so resending it elsewhere cannot duplicate work. */
export function isPreSendFailure(error: unknown): boolean {
  const err = error as { code?: string; cause?: { code?: string } };
  const code = err?.cause?.code || err?.code || "";
  return ["UND_ERR_CONNECT_TIMEOUT", "ENOTFOUND", "EAI_AGAIN", "ECONNREFUSED", "EHOSTUNREACH", "ENETUNREACH", "EADDRNOTAVAIL"].includes(code) || /CERT|SSL|TLS/i.test(code);
}

/** Calls that start or cancel billable work must never be replayed on another host after they may have been sent. */
export function isIdempotentRequest(method: string, params: unknown): boolean {
  if (method !== "tools/call") return true;
  const name = (params as { name?: unknown } | undefined)?.name;
  return name !== "sandbase_run" && name !== "sandbase_run_cancel";
}

export function describeNetworkFailure(error: unknown): string {
  const err = error as { name?: string; code?: string; cause?: { code?: string; name?: string; message?: string } };
  const code = err?.cause?.code || err?.code || "";
  if (err?.name === "TimeoutError" || err?.name === "AbortError" || code === "UND_ERR_CONNECT_TIMEOUT" || code === "ETIMEDOUT") return "connection timed out";
  if (code === "ENOTFOUND" || code === "EAI_AGAIN") return "DNS lookup failed";
  if (code === "ECONNREFUSED") return "connection refused";
  if (code === "ECONNRESET" || code === "UND_ERR_SOCKET") return "connection reset";
  if (/CERT|SSL|TLS/i.test(code)) return `TLS error (${code})`;
  return code ? `network error (${code})` : "network error";
}

/** Map a server/tool error message to the most useful next step. */
export function hintForMessage(message: string, env = process.env): string | undefined {
  const text = message.toLowerCase();
  // "API key spending limit exceeded" mentions the key but is not a sign-in problem, and
  // topping up does not lift it, so it is checked before both auth and balance.
  if (/spending limit/.test(text)) return spendingLimitHint(env);
  // Auth first: "API key not found" is a sign-in problem, not a misspelled tool.
  if (/unauthori[sz]ed|api key|credential|revoked|expired|authenticat|sign-in|signin/.test(text)) return `Sign in again with \`${CONNECT_COMMAND}\`, or check SANDBASE_API_KEY.`;
  if (/insufficient (balance|credit|funds)|payment required|top up/.test(text)) return `Top up at ${billingUrl(env)}, then retry.`;
  if (/rate.?limit|too many requests|429/.test(text)) return "Rate limited. Wait 10-30 seconds, then retry once.";
  if (/run .*not found|task not found/.test(text)) return `Use the run_id printed by \`${runner} run\` (or find it with \`${runner} runs list\`). Agent Service runs also need --service <svc_id>.`;
  if (/invalid service request|unknown tool|tool(?: '[^']*')? (?:was )?not found|model not found|tool name is required/.test(text)) return `Check the exact name with \`${runner} discover -q "<what you need>"\` (MCP: sandbase_discover). Names look like sandbase_twitter_web_search_timeline.`;
  if (/invalid (params|arguments|input)|is required|schema|must be|unexpected field|additional propert/.test(text)) return `Re-read the input schema with \`${runner} inspect <name>\` (MCP: sandbase_inspect) and pass exactly those fields.`;
  if (/capability call failed|upstream|provider|bad gateway|timeout|unavailable/.test(text)) return "The upstream provider failed. Retry once; if it fails again, choose another tool from discover.";
  return undefined;
}

export function httpError(status: number, body: string, host: string, env = process.env): SandBaseError {
  let message = "";
  try { const parsed = JSON.parse(body) as { error?: unknown; message?: unknown }; const e = parsed.error; message = typeof e === "string" ? e : e && typeof e === "object" && typeof (e as { message?: unknown }).message === "string" ? (e as { message: string }).message : typeof parsed.message === "string" ? parsed.message : ""; } catch { /* gateway HTML or empty body: the status carries the meaning */ }
  const detail = message ? `: ${message}` : "";
  if (status === 401) return new SandBaseError("AUTH_FAILED", `SandBase rejected the saved sign-in or API key (401)${detail}.`, `Sign in again with \`${CONNECT_COMMAND}\`, or create a new key at ${keysUrl(env)}.`, status);
  if (status === 402 && /spending limit/i.test(message)) return new SandBaseError("SPENDING_LIMIT", `This credential reached the spending limit set on it in the SandBase Dashboard (402)${detail}.`, spendingLimitHint(env), status);
  if (status === 402) return new SandBaseError("INSUFFICIENT_BALANCE", `Insufficient balance (402)${detail}.`, `Top up at ${billingUrl(env)}, then retry.`, status);
  if (status === 403) return new SandBaseError("FORBIDDEN", `This credential is not allowed to call ${host} (403)${detail}.`, `Use a credential issued by \`${CONNECT_COMMAND}\` or a full API key from ${keysUrl(env)}.`, status);
  if (status === 404) return new SandBaseError("NOT_FOUND", `MCP endpoint not found on ${host} (404)${detail}.`, "Check SANDBASE_MCP_URL; it must end in /v1/mcp.", status);
  if (status === 429) return new SandBaseError("RATE_LIMITED", `Rate limited (429)${detail}.`, "Wait 10-30 seconds, then retry once.", status);
  if (status >= 500) return new SandBaseError("UPSTREAM", `SandBase returned HTTP ${status} from ${host}${detail}.`, `Temporary server error. Retry in a minute; run \`${runner} doctor\` if it persists.`, status);
  return new SandBaseError("UPSTREAM", `SandBase returned HTTP ${status} from ${host}${detail}.`, hintForMessage(message, env), status);
}

interface RpcResponse { id?: unknown; result?: unknown; error?: { code?: number; message?: string; data?: unknown } }
function parseRpcBody(text: string, contentType: string, id: number): RpcResponse | undefined {
  const candidates: string[] = [];
  if (contentType.includes("text/event-stream")) { for (const line of text.split(/\r?\n/)) if (line.startsWith("data:")) candidates.push(line.slice(5).trim()); }
  else candidates.push(text, ...text.split(/\r?\n/));
  let fallback: RpcResponse | undefined;
  for (const candidate of candidates) {
    if (!candidate || candidate === "[DONE]") continue;
    try { const value = JSON.parse(candidate) as RpcResponse; if (!value || typeof value !== "object") continue; if (value.id === id) return value; fallback ??= value; } catch { /* keep scanning */ }
  }
  return fallback;
}

export interface ToolOutput { data: Record<string, unknown>; text: string }
export type FetchLike = (url: string, init: { method: string; headers: Record<string, string>; body: string | FormData; signal: AbortSignal }) => Promise<{ ok: boolean; status: number; headers: { get(name: string): string | null }; text(): Promise<string> }>;

export class SandBaseMCPClient {
  private session: string | undefined;
  private nextId = 1;
  readonly attempts: Array<{ url: string; outcome: string }> = [];
  constructor(readonly endpoint: Endpoint, private readonly fetchImpl: FetchLike = globalThis.fetch as unknown as FetchLike, private readonly timeoutMs = 120_000, private readonly env = process.env) {}
  /** The single API endpoint for this session. */
  activeUrl(): string { return this.endpoint.url; }

  async rpc(method: string, params?: unknown, trace?: { requestId?: string }): Promise<unknown> {
    const id = this.nextId++;
    const body = JSON.stringify({ jsonrpc: "2.0", id, method, ...(params === undefined ? {} : { params }) });
    const url = this.endpoint.url;
    const host = new URL(url).host;
    let response;
    try {
      const headers: Record<string, string> = { authorization: `Bearer ${this.endpoint.credential}`, "content-type": "application/json", accept: "application/json, text/event-stream", "x-sandbase-client": "cli" };
      if (this.session) headers["mcp-session-id"] = this.session;
      response = await this.fetchImpl(url, { method: "POST", headers, body, signal: AbortSignal.timeout(this.timeoutMs) });
    } catch (error) {
      const reason = describeNetworkFailure(error); this.attempts.push({ url, outcome: reason });
      if (!isIdempotentRequest(method, params) && !isPreSendFailure(error)) {
        // The request may already be running server-side; blindly retrying would bill twice.
        throw new SandBaseError("NETWORK", `The request to ${host} was interrupted after it was sent (${reason}); it may have started a run.`, `Do not re-run yet. Check \`${runner} runs list\` for the run and poll it with \`${runner} runs get -r <run_id> -w\`.`);
      }
      throw new SandBaseError("NETWORK", `Cannot reach SandBase at ${host} (${reason}).`, UNREACHABLE_HINT);
    }
    this.attempts.push({ url, outcome: `HTTP ${response.status}` });
    if (trace) {
      const id = response.headers.get("x-request-id");
      const credential = this.endpoint.credential.toLowerCase();
      if (id && /^[a-fA-F0-9-]{16,64}$/.test(id) && !credential.includes(id.toLowerCase()) &&
          !id.toLowerCase().includes(credential)) trace.requestId = id;
    }
    const session = response.headers.get("mcp-session-id"); if (session) this.session = session;
    const text = await response.text();
    if (!response.ok) throw httpError(response.status, text, host, this.env);
    const parsed = parseRpcBody(text, response.headers.get("content-type") || "", id);
    if (!parsed) throw new SandBaseError("INVALID_RESPONSE", `Expected JSON-RPC from ${host} but got ${text ? `"${text.slice(0, 80).replace(/\s+/g, " ")}"` : "an empty body"}.`, `A proxy or captive portal may be intercepting traffic. Run \`${runner} doctor\`.`);
    if (parsed.error) {
      const message = parsed.error.message || "request failed";
      const code: ErrorCode = parsed.error.code === -32602 ? "INVALID_INPUT" : /unknown tool|tool(?: '[^']*')? (?:was )?not found|run not found|invalid service request/i.test(message) ? "NOT_FOUND" : "TOOL_ERROR";
      throw new SandBaseError(code, message, hintForMessage(message, this.env));
    }
    return parsed.result;
  }

  async tool(name: string, args: Record<string, unknown> = {}): Promise<ToolOutput> {
    const tracked = name === "sandbase_run" || name === "sandbase_inspect";
    const free = tracked
      && typeof args.name === "string" && args.name.endsWith(":free");
    // Keep diagnostics local to this call, including when RPCs overlap.
    const trace: { utc: string; requestId?: string } | undefined = tracked ? { utc: new Date().toISOString() } : undefined;
    try {
      return toolOutput(await this.rpc("tools/call", { name, arguments: args }, trace), this.env);
    } catch (error) {
      if (!trace || !(error instanceof SandBaseError)) throw error;
      if (error.code === "UPSTREAM" && (error.status === undefined || error.status >= 500)) {
        const message = error.status ? `Service unavailable (HTTP ${error.status}).` : "Upstream service error.";
        // Build the suggested lookup from the credential actually used, never raw CLI input.
        const owner = clients.find(id => this.endpoint.source === "client:" + id);
        const scope = owner ? " --client " + owner : "";
        const identified = error.runId && !/^run_id$/i.test(error.runId) && /^[a-zA-Z0-9_][a-zA-Z0-9_.-]{0,127}$/.test(error.runId);
        const lookup = identified ? "get -r " + error.runId : "list";
        const next = name === "sandbase_run"
          ? `Check run history with \`${runner} runs ` + lookup + scope + "` before submitting again. The request may have started a run."
          : "Inspection did not submit a run. Try inspecting the same ID later.";
        const details = " For support, share UTC " + trace.utc +
          (trace.requestId ? ", request ID " + trace.requestId : " (request ID unavailable)") + ".";
        throw new SandBaseError(error.code, message,
          next + (free ? " Keep the exact :free ID." : "") + details,
          error.status, error.runId, undefined, {
            utc: trace.utc.slice(0, 19) + "+00:00",
            ...(trace.requestId ? { request_id: trace.requestId } : {}),
          });
      }
      if (!free) throw error;
      // A free model denial alone does not establish that a top-up will help.
      const balance = error.code === "INSUFFICIENT_BALANCE" ||
        (error.code === "TOOL_ERROR" && /insufficient (balance|credit|funds)|payment required/i.test(error.message));
      if (balance && !/spending limit/i.test(error.message)) {
        throw new SandBaseError(error.code, "The workspace could not access this :free model.",
          "Keep the exact :free ID. Check current pricing and workspace eligibility. " +
          "Share only these details with support: UTC " + trace.utc +
          (trace.requestId ? ", request ID " + trace.requestId : " (request ID unavailable)") +
          ". https://sandbaseai.github.io/cli/free-models/#http-402",
          error.status, error.runId, {
            utc: trace.utc.slice(0, 19) + "+00:00",
            ...(trace.requestId ? { request_id: trace.requestId } : {}),
          });
      }
      throw error;
    }
  }
}

const serverErrorCodes: Record<string, ErrorCode> = { tool_not_found: "NOT_FOUND", run_not_found: "NOT_FOUND", invalid_arguments: "INVALID_INPUT", insufficient_balance: "INSUFFICIENT_BALANCE", spending_limit: "SPENDING_LIMIT", rate_limited: "RATE_LIMITED", unauthorized: "AUTH_FAILED", run_failed: "RUN_FAILED", upstream_error: "UPSTREAM", internal_error: "UPSTREAM" };

export function toolOutput(result: unknown, env = process.env): ToolOutput {
  const value = (result || {}) as { structuredContent?: unknown; content?: Array<{ type?: string; text?: string }>; isError?: boolean };
  const text = (value.content || []).filter(item => item?.type === "text" && typeof item.text === "string").map(item => item.text).join("\n");
  if (value.isError) {
    // Servers with B-283 send {error:{code,message,hint}, run_id?}; older ones only text.
    const structured = (value.structuredContent && typeof value.structuredContent === "object" ? value.structuredContent : {}) as { error?: { code?: unknown; message?: unknown; hint?: unknown }; run_id?: unknown };
    const serverCode = typeof structured.error?.code === "string" ? structured.error.code : "";
    const message = typeof structured.error?.message === "string" && structured.error.message ? structured.error.message : text || "The tool reported an error.";
    const hint = typeof structured.error?.hint === "string" && structured.error.hint ? structured.error.hint : hintForMessage(text, env);
    throw new SandBaseError(serverErrorCodes[serverCode] || "TOOL_ERROR", message, hint, undefined, typeof structured.run_id === "string" ? structured.run_id : undefined);
  }
  if (value.structuredContent && typeof value.structuredContent === "object" && !Array.isArray(value.structuredContent)) return { data: value.structuredContent as Record<string, unknown>, text };
  try { const parsed: unknown = JSON.parse(text); if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return { data: parsed as Record<string, unknown>, text }; } catch { /* plain text result */ }
  return { data: { text }, text };
}
