import assert from "node:assert/strict";
import { mkdtemp, readFile, writeFile, mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PassThrough } from "node:stream";
import { pathToFileURL } from "node:url";
import test from "node:test";
import { httpError, resolveEndpoint, SandBaseError, SandBaseMCPClient, type FetchLike } from "../src/agent/client.js";
import { formatPrice, generatedFiles, resolveSchema, runAgentCommand, uploadUrlFor } from "../src/agent/commands.js";
import { probeEndpoint } from "../src/agent/probe.js";
import { compareVersions, updateNotice } from "../src/agent/update.js";

type Reply = { status?: number; body: unknown; contentType?: string };
type Call = { url: string; method: string; params: Record<string, unknown> | undefined; authorization: string | undefined };
function connectTimeout(): Error { const error = new TypeError("fetch failed") as TypeError & { cause?: unknown }; error.cause = { code: "UND_ERR_CONNECT_TIMEOUT" }; return error; }
function fakeFetch(handler: (call: Call) => Reply | Error): { fetch: FetchLike; calls: Call[] } {
  const calls: Call[] = [];
  const fetch: FetchLike = async (url, init) => {
    const request = JSON.parse(String(init.body)) as { id: number; method: string; params?: Record<string, unknown> };
    const call = { url, method: request.method, params: request.params, authorization: init.headers.authorization };
    calls.push(call);
    const reply = handler(call);
    if (reply instanceof Error) throw reply;
    const body = typeof reply.body === "string" ? reply.body : JSON.stringify({ jsonrpc: "2.0", id: request.id, ...(reply.body as object) });
    return { ok: (reply.status ?? 200) < 300, status: reply.status ?? 200, headers: { get: (name: string) => name === "content-type" ? reply.contentType ?? "application/json" : null }, text: async () => body };
  };
  return { fetch, calls };
}
const toolResult = (data: unknown): Reply => ({ body: { result: { content: [{ type: "text", text: JSON.stringify(data) }], structuredContent: data, isError: false } } });
async function home(): Promise<NodeJS.ProcessEnv> { const root = await mkdtemp(join(tmpdir(), "sandbase-agent-")); return { HOME: root, SANDBASE_HOME: join(root, ".sandbase"), SANDBASE_NO_UPDATE_CHECK: "1" }; }
async function connected(env: NodeJS.ProcessEnv, client = "codex", mcpUrl = "https://api.sandbase.ai/v1/mcp"): Promise<void> {
  await mkdir(env.SANDBASE_HOME!, { recursive: true });
  await writeFile(join(env.SANDBASE_HOME!, "credentials.json"), JSON.stringify({ [client]: { credential: "test-credential-value", credentialId: "k", keyPrefix: "p", client, scope: ["mcp:invoke"], mcpUrl, createdAt: "now" } }));
}
async function cli(command: Parameters<typeof runAgentCommand>[0], argv: string[], env: NodeJS.ProcessEnv, fetch: FetchLike) {
  const out: string[] = [], err: string[] = [];
  let clock = 0;
  const code = await runAgentCommand(command, argv, { env, fetchImpl: fetch, out: text => void out.push(text), err: text => void err.push(text), sleep: async ms => { clock += ms; }, now: () => clock });
  return { code, out: out.join("\n"), err: err.join("\n") };
}

test("credential precedence: env key, then stored key, then a connected client", async () => {
  const env = await home();
  await assert.rejects(resolveEndpoint({}, env), (error: SandBaseError) => error.code === "AUTH_REQUIRED" && /connect/.test(error.hint ?? ""));
  await connected(env, "claude-code");
  assert.equal((await resolveEndpoint({}, env)).source, "client:claude-code");
  await writeFile(join(env.SANDBASE_HOME!, "cli-key.json"), JSON.stringify({ key: "stored-key", addedAt: "now" }));
  assert.equal((await resolveEndpoint({}, env)).credential, "stored-key");
  assert.equal((await resolveEndpoint({ client: "claude-code" }, env)).source, "client:claude-code");
  assert.equal((await resolveEndpoint({}, { ...env, SANDBASE_API_KEY: "env-key" })).credential, "env-key");
  await assert.rejects(resolveEndpoint({ client: "cursor" }, env), /No SandBase credential is stored for client "cursor"/);
});

test("resolveEndpoint carries the single API host; SANDBASE_MCP_URL overrides it", async () => {
  const env = await home(); await connected(env);
  assert.equal((await resolveEndpoint({}, env)).url, "https://api.sandbase.ai/v1/mcp");
  assert.equal((await resolveEndpoint({}, { ...env, SANDBASE_MCP_URL: "https://api.test/v1/mcp" })).url, "https://api.test/v1/mcp");
  await assert.rejects(resolveEndpoint({}, { ...env, SANDBASE_MCP_URL: "https://api.test/not-mcp" }), /SANDBASE_MCP_URL must be/);
});

test("a single endpoint failure is reported as-is; there is no cross-host retry", async () => {
  const env = await home(); await connected(env);
  const { fetch, calls } = fakeFetch(() => connectTimeout());
  const client = new SandBaseMCPClient(await resolveEndpoint({}, env), fetch, 1000, env);
  await assert.rejects(client.tool("sandbase_account"), (error: SandBaseError) => error.code === "NETWORK" && /api\.sandbase\.ai/.test(error.message));
  assert.equal(calls.length, 1, "the one host is tried once, not fanned out");
});

test("network and HTTP failures carry a code and a next step", async () => {
  const env = await home(); await connected(env, "codex", "https://api.sandbase.ai/v1/mcp");
  const { fetch } = fakeFetch(() => connectTimeout());
  const result = await cli("balance", [], env, fetch);
  assert.equal(result.code, 1); assert.match(result.err, /Error \[NETWORK\]: Cannot reach SandBase at api\.sandbase\.ai \(connection timed out\)/); assert.match(result.err, /Next: .*sandbase doctor/); assert.doesNotMatch(result.err, /FALLBACK/);
  const limit = httpError(402, '{"error":"API key spending limit exceeded"}', "api.sandbase.ai");
  assert.equal(limit.code, "SPENDING_LIMIT"); assert.match(limit.hint ?? "", /console\/keys/); assert.doesNotMatch(limit.hint ?? "", /connect|Top up at/);
  assert.equal(httpError(402, '{"error":"insufficient balance"}', "api.sandbase.ai").code, "INSUFFICIENT_BALANCE");
  assert.match(httpError(401, "<html>", "api.sandbase.ai").hint ?? "", /connect/);
  const json = await cli("balance", ["-j"], env, fetch);
  assert.equal(JSON.parse(json.out).error.code, "NETWORK"); assert.doesNotMatch(json.out + json.err, /test-credential-value/);
});

test("planned listings have no generated run instructions in discovery or inspection", async () => {
  const env = await home();
  await connected(env, "codex", "http://127.0.0.1:9/v1/mcp");
  for (const marker of [{ status: "coming_soon" }, { tags: ["coming-soon"] }, { capability_tags: ["coming-soon"] }]) {
    const item = { ...marker, name: "demo/planned", pricing: { base_price: "1" }, description: "Preview" };
    const search = fakeFetch(() => toolResult({ data: [item, { name: "demo/live", pricing: { base_price: "2" } }] }));
    const found = await cli("search", ["demo"], env, search.fetch);
    assert.match(found.out, /demo\/planned.*Coming soon/);
    assert.match(found.out, /demo\/live.*\$2\/call/);
    assert.doesNotMatch(found.out, /ready-to-run/);
    const inspect = fakeFetch(() => toolResult(item));
    const result = await cli("inspect", [item.name], env, inspect.fetch);
    assert.equal(result.code, 0);
    assert.match(result.out, /Coming soon/);
    assert.doesNotMatch(result.out, /sandbase run|sandbase_run|Price:/);
    const json = JSON.parse((await cli("inspect", [item.name, "-j"], env, inspect.fetch)).out);
    assert.equal(json.status, "coming_soon");
    assert.equal(json.cli, undefined);
    assert.equal(json.example_arguments, undefined);
    assert.equal(json.description, item.description);
  }
});

test("discover and inspect show no health column or line", async () => {
  const env = await home(); await connected(env, "codex", "http://127.0.0.1:9/v1/mcp");
  const discover = fakeFetch(() => toolResult({ data: [{ tool_name: "sandbase_a", category: "api", vendor: "V", pricing: { base_price: "0.01" }, description: "x", metrics: { status: "stable" } }], count: 1 }));
  const found = await cli("discover", ["-q", "a"], env, discover.fetch);
  assert.match(found.out, /TOOL\s+TYPE\s+VENDOR\s+PRICE\s+DESCRIPTION/); assert.doesNotMatch(found.out, /HEALTH|stable/);
  const inspect = fakeFetch(() => toolResult({ tool_name: "sandbase_a", description: "x", pricing: { base_price: "0.01" }, inputSchema: { type: "object", properties: {} }, metrics: { status: "stable" } }));
  assert.doesNotMatch((await cli("inspect", ["sandbase_a"], env, inspect.fetch)).out, /Health/);
});

test("run -w keeps waiting while files are transferred, drops stale hints, and announces the run id on stderr", async () => {
  const env = await home(); await connected(env, "codex", "http://127.0.0.1:9/v1/mcp");
  let polls = 0;
  const { fetch } = fakeFetch(call => {
    const name = (call.params as { name?: string } | undefined)?.name;
    if (name === "sandbase_run") return toolResult({ prediction_id: "pred_t", status: "running", output: null, hints: ["Run is still in progress."] });
    if (name === "sandbase_run_get") return toolResult(++polls < 6 ? { run_id: "pred_t", status: "completed", hints: ["The run completed and its files are still being transferred. Poll sandbase_run_get again in a few seconds."] } : { run_id: "pred_t", status: "completed", output: ["https://cdn.test/t.mp4"] });
    if (call.method === "tasks/result") return { body: { result: { structuredContent: { status: "completed", output: null } } } };
    return { body: { error: { code: -32601, message: "unexpected" } } };
  });
  const json = await cli("run", ["sandbase_video", "-i", "{}", "-w", "-j"], env, fetch);
  assert.equal(json.code, 0, json.err);
  assert.deepEqual(JSON.parse(json.out).output, ["https://cdn.test/t.mp4"]);
  assert.match(json.err, /Run pred_t started; waiting for the result.*sandbase runs get -r pred_t -w/);
  polls = 0;
  const text = await cli("run", ["sandbase_video", "-i", "{}", "-w"], env, fetch);
  assert.match(text.out, /Status: completed/); assert.doesNotMatch(text.out, /still in progress|being transferred/);
});

test("discover help and invalid queries stay local and suggest the public catalog", async () => {
  const env = await home();
  const { fetch, calls } = fakeFetch(() => toolResult({ data: [] }));
  for (const flag of ["-h", "--help"]) {
    const help = await cli("discover", [flag], env, fetch);
    assert.equal(help.code, 0);
    assert.match(help.out, /Usage: sandbase discover/);
    assert.match(help.out, /文生图/);
    assert.doesNotMatch(help.out, /sandbase upload/);
  }
  for (const args of [[], ["-l", "101"], ["--vendor", " "], ["--bad"]]) {
    const result = await cli("discover", [...args, "-j"], env, fetch);
    assert.equal(result.code, 2);
    assert.match(JSON.parse(result.out).error.hint, /Usage: sandbase discover/);
  }
  for (const name of ["exa/search", "deepseek/deepseek-v4.1-flash:free", "exa/search-private", "private/model"]) {
    const result = await cli("inspect", ["--name", name, "-j"], env, fetch);
    const failure = JSON.parse(result.out).error;
    assert.equal(failure.code, "AUTH_REQUIRED");
    const suffix = name.includes("private") ? "" : "#filters=q=" + encodeURIComponent(name);
    assert.ok(failure.hint.endsWith("/cli/catalog/" + suffix));
    assert.doesNotMatch(failure.hint, /private/);
  }
  const guest = await cli("discover", ["web search", "-j"], env, fetch);
  assert.equal(guest.code, 1);
  assert.ok(JSON.parse(guest.out).error.hint.endsWith("/cli/catalog/#filters=q=web-search"));
  for (const [query, type, suffix] of [
    ["文生图", "image", "zh/catalog/#filters=q=text-to-image&type=image"],
    ["图生视频", "video", "zh/catalog/#filters=q=image-to-video&type=video"],
    ["音频转文本", "audio", "zh/catalog/#filters=q=speech-to-text&type=audio"],
    ["录音转文字", "audio", "zh/catalog/#filters=q=speech-to-text&type=audio"],
    ["录音转写 private", "audio", "zh/catalog/#filters=type=audio"],
    ["Transcribe Recording", "audio", "catalog/#filters=q=speech-to-text&type=audio"],
    ["Recording transcription", "audio", "catalog/#filters=q=speech-to-text&type=audio"],
    ["Speech Recognition", "audio", "catalog/#filters=q=speech-to-text&type=audio"],
    ["Speech To Text", "audio", "catalog/#filters=q=speech-to-text&type=audio"],
    ["文字转语音", "audio", "zh/catalog/#filters=q=text-to-speech&type=audio"],
    ["text-to-video", "image", "catalog/#filters=type=image"],
    ["图生图 private", "image", "zh/catalog/#filters=type=image"],
  ] as const) {
    const result = await cli("search", [query, "-t", type, "--vendor", "private", "-j"], env, fetch);
    assert.ok(JSON.parse(result.out).error.hint.endsWith("/cli/" + suffix));
    assert.doesNotMatch(result.out, /private/);
  }
  for (const [query, suffix] of [
    ["视频号评论", "zh/catalog/#filters=q=" + encodeURIComponent("视频号评论") + "&type=api"],
    ["google lens", "catalog/#filters=q=Google+Lens&type=api"],
    ["视频号评论 private", "zh/catalog/#filters=type=api"],
    ["免费接口", "zh/catalog/#filters=q=free+API"],
  ] as const) {
    const result = await cli("search", [query, "-t", "api", "--vendor", "private", "-j"], env, fetch);
    const hint = JSON.parse(result.out).error.hint;
    assert.ok(hint.endsWith("/cli/" + suffix), hint);
    assert.doesNotMatch(hint, /private/);
  }
  for (const type of ["embedding", "llm", "api", "multimodal", "api&private"]) {
    const filtered = await cli("discover", ["private query", "-t", type, "--vendor", "private-vendor", "-j"], env, fetch);
    const hint = JSON.parse(filtered.out).error.hint;
    assert.doesNotMatch(hint, /private/);
    const suffix = ["embedding", "llm", "api"].includes(type) ? "#filters=type=" + type : "";
    assert.ok(hint.endsWith("/cli/catalog/" + suffix));
  }
  assert.equal(calls.length, 0);
  await connected(env, "codex", "http://127.0.0.1:9/v1/mcp");
  const none = await cli("discover", ["--vendor", "demo"], env, fetch);
  assert.match(none.out, /No tools matched these filters/);
  assert.match(none.out, /sandbaseai.github.io\/cli\/catalog/);
});

test("discover renders a table with price and next step; zero results show server hints", async () => {
  const env = await home(); await connected(env, "codex", "http://127.0.0.1:9/v1/mcp");
  const { fetch, calls } = fakeFetch(call => toolResult(call.params?.arguments && (call.params.arguments as { q?: string }).q === "none" ? { data: [], count: 0, hints: ["Try different keywords."] } : { data: [{ tool_name: "sandbase_flux", category: "multimodal", vendor: "BFL", pricing: { base_price: "0.0480" }, run_count: 12, description: "Text to image" }], count: 1 }));
  const found = await cli("discover", ["-q", "image generation", "-l", "5"], env, fetch);
  assert.equal(found.code, 0); assert.match(found.out, /sandbase_flux\s+multimodal\s+BFL\s+\$0\.048\/call/); assert.match(found.out, /Next: sandbase inspect/);
  assert.deepEqual(calls[0]!.params, { name: "sandbase_discover", arguments: { q: "image generation", limit: 5 } });
  assert.equal(calls[0]!.authorization, "Bearer test-credential-value");
  const none = await cli("discover", ["none"], env, fetch);
  assert.match(none.out, /No tools matched "none"/); assert.match(none.out, /Try different keywords/);
  assert.equal((await cli("discover", [], env, fetch)).code, 2);
});

test("search alias shares discovery help, validation and request format", async () => {
  const env = await home();
  const { fetch, calls } = fakeFetch(() => toolResult({ data: [], count: 0 }));
  const help = await cli("search", ["--help"], env, fetch);
  assert.equal(help.code, 0);
  assert.match(help.out, /sandbase search/);
  assert.match(help.out, /cli\/catalog/);
  assert.equal((await cli("search", ["exa", "--limit", "0"], env, fetch)).code, 2);
  assert.equal(calls.length, 0);
  await connected(env, "codex", "http://127.0.0.1:9/v1/mcp");
  const args = ["网页搜索", "exa", "-t", "api", "-l", "3", "-j"];
  const alias = await cli("search", args, env, fetch);
  const canonical = await cli("discover", args, env, fetch);
  assert.equal(alias.code, 0);
  assert.deepEqual(JSON.parse(alias.out), JSON.parse(canonical.out));
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[0]!.params, calls[1]!.params);
  assert.equal(calls[0]!.params?.name, "sandbase_discover");
});

test("inspect resolves $ref schemas into fields and a runnable example", async () => {
  const schema = { $ref: "#/components/schemas/GenerationRequest", components: { schemas: { GenerationRequest: { type: "object", required: ["keyword"], properties: { keyword: { type: "string", description: "Search keyword", example: "OpenAI" }, search_type: { type: "string", default: "Top" } } } } } };
  assert.deepEqual(Object.keys((resolveSchema(schema).properties ?? {}) as object), ["keyword", "search_type"]);
  const env = await home(); await connected(env, "codex", "http://127.0.0.1:9/v1/mcp");
  const { fetch } = fakeFetch(() => toolResult({ tool_name: "sandbase_twitter_search", model: "twitter/search", category: "api", description: "Search posts", pricing: { base_price: "0" }, inputSchema: schema }));
  const text = await cli("inspect", ["sandbase_twitter_search"], env, fetch);
  assert.match(text.out, /keyword\s+string\s+yes\s+Search keyword/); assert.match(text.out, /sandbase run sandbase_twitter_search -i '\{"keyword":"OpenAI"\}'/);
  const json = JSON.parse((await cli("inspect", ["sandbase_twitter_search", "-j"], env, fetch)).out);
  assert.deepEqual(json.example_arguments, { keyword: "OpenAI" }); assert.equal(json.inputSchema.type, "object");
  assert.equal(formatPrice({ input_per_million: "2.500000", output_per_million: "10.000000" }), "$2.5/$10 per 1M tok");
});

test("run -w polls an async run to completion, fetches its output, and -o keeps it out of stdout", async () => {
  const env = await home(); await connected(env, "codex", "http://127.0.0.1:9/v1/mcp");
  let polls = 0;
  const { fetch, calls } = fakeFetch(call => {
    const name = (call.params as { name?: string } | undefined)?.name;
    if (call.method === "tools/call" && name === "sandbase_run") return toolResult({ prediction_id: "pred_1", status: "running", output: null, taskId: "pred_1" });
    if (call.method === "tools/call" && name === "sandbase_run_get") return toolResult({ run_id: "pred_1", model: "kling/video", status: ++polls < 3 ? "running" : "completed", cost: "0.2000" });
    if (call.method === "tasks/result") return { body: { result: { content: [{ type: "text", text: "" }], structuredContent: { prediction_id: "pred_1", status: "completed", output: [{ url: "https://cdn.test/video.mp4" }] } } } };
    return { body: { error: { code: -32601, message: "unexpected" } } };
  });
  const file = join(env.HOME!, "result.json");
  const result = await cli("run", ["sandbase_kling_video", "-i", '{"prompt":"a cat"}', "-w", "-o", file, "-j"], env, fetch);
  assert.equal(result.code, 0, result.err);
  const view = JSON.parse(result.out);
  assert.equal(view.status, "completed"); assert.equal(view.cost, "0.2000"); assert.equal(view.output_file, file); assert.equal(view.output, undefined);
  assert.deepEqual(JSON.parse(await readFile(file, "utf8")), [{ url: "https://cdn.test/video.mp4" }]);
  assert.deepEqual(calls[0]!.params, { name: "sandbase_run", arguments: { name: "sandbase_kling_video", arguments: { prompt: "a cat" } } });
  assert.ok(calls.some(call => call.method === "tasks/result"));
});

test("a run still going at --timeout prints the resume command; a failed run exits 1", async () => {
  const env = await home(); await connected(env, "codex", "http://127.0.0.1:9/v1/mcp");
  const running = fakeFetch(call => toolResult((call.params as { name?: string }).name === "sandbase_run" ? { prediction_id: "pred_2", status: "running" } : { run_id: "pred_2", status: "running" }));
  const slow = await cli("run", ["sandbase_video", "-i", "{}", "-w", "--timeout", "5"], env, running.fetch);
  assert.equal(slow.code, 0); assert.match(slow.out, /still running when --timeout elapsed/); assert.match(slow.out, /Next: sandbase runs get -r pred_2 -w/);
  const failing = fakeFetch(call => call.method === "tasks/result" ? { body: { result: { structuredContent: { status: "failed", error: { message: "content policy" } } } } } : toolResult((call.params as { name?: string }).name === "sandbase_run" ? { prediction_id: "pred_3", status: "running" } : { run_id: "pred_3", status: "failed" }));
  const failed = await cli("runs", ["get", "-r", "pred_3"], env, failing.fetch);
  assert.equal(failed.code, 1); assert.match(failed.out, /Status: failed/); assert.match(failed.out, /content policy/);
  const bad = await cli("run", ["sandbase_video", "-i", "not json"], env, running.fetch);
  assert.equal(bad.code, 2); assert.match(bad.err, /not valid JSON/);
});

test("tool errors from the server are mapped to actionable hints", async () => {
  const env = await home(); await connected(env, "codex", "http://127.0.0.1:9/v1/mcp");
  const { fetch } = fakeFetch(() => ({ body: { error: { code: -32600, message: "invalid service request" } } }));
  const result = await cli("inspect", ["nope"], env, fetch);
  assert.equal(result.code, 1); assert.match(result.err, /\[NOT_FOUND\]/); assert.match(result.err, /sandbase discover -q/);
});

test("keys add stores a 0600 key used before client records", async () => {
  const env = await home(); await connected(env);
  const added = await cli("keys", ["add", "-k", "sb-test-1234567890"], env, fakeFetch(() => toolResult({})).fetch);
  assert.equal(added.code, 0); assert.doesNotMatch(added.out, /sb-test-1234567890/);
  assert.equal((await resolveEndpoint({}, env)).source, "keys");
  assert.equal((await cli("keys", ["remove"], env, fakeFetch(() => toolResult({})).fetch)).code, 0);
  assert.equal((await resolveEndpoint({}, env)).source, "client:codex");
});

test("doctor probe reports the active host and balance, or the exact failure", async () => {
  // Happy path: the API host answers directly, no cross-host fallback involved.
  const ok = fakeFetch(call => call.method === "tools/list" ? { body: { result: { tools: [{ name: "sandbase_discover" }] } } } : call.method === "initialize" ? { body: { result: {} } } : toolResult({ balance: "3.2" }));
  const env = await home();
  const good = await probeEndpoint("codex", "secret", "https://api.sandbase.ai/v1/mcp", env, ok.fetch, 1000);
  assert.equal(good.ok, true); assert.match(good.line, /network=ok, endpoint=api\.sandbase\.ai/); assert.match(good.line, /balance=\$3\.2/); assert.doesNotMatch(good.line, /fallback=|mirror/);
  // Unreachable: a plain network failure on the one host, no cross-host switch.
  const down = await probeEndpoint("codex", "secret", "https://api.sandbase.ai/v1/mcp", env, fakeFetch(() => connectTimeout()).fetch, 1000);
  assert.equal(down.ok, false); assert.match(down.line, /network=failed, code=NETWORK/); assert.match(down.line, /api\.sandbase\.ai/);
  const denied = fakeFetch(() => ({ status: 401, body: '{"error":"invalid API key"}' }));
  const bad = await probeEndpoint("codex", "secret", "http://127.0.0.1:9/v1/mcp", env, denied.fetch, 1000);
  assert.equal(bad.ok, false); assert.match(bad.line, /network=failed, code=AUTH_FAILED/); assert.match(bad.line, /next_step=.*connect/); assert.doesNotMatch(bad.line, /secret/);
});

test("update notice compares semver and is suppressed when disabled", async () => {
  assert.equal(compareVersions("0.10.0", "0.9.9"), 1); assert.equal(compareVersions("v1.2.3", "1.2.3"), 0); assert.equal(compareVersions("0.2.0", "0.2.1"), -1);
  const env = { ...(await home()), SANDBASE_NO_UPDATE_CHECK: "" , CI: "", NODE_ENV: "" };
  const registry = (async () => ({ ok: true, json: async () => ({ version: "99.0.0" }) })) as unknown as typeof fetch;
  assert.match((await updateNotice(env, registry)) ?? "", /Update available: @sandbaseai\/cli .* → 99\.0\.0.*sandbase setup.*skill\.md/);
  assert.equal(await updateNotice({ ...env, SANDBASE_NO_UPDATE_CHECK: "1" }, registry), undefined);
});

async function bridge(env: NodeJS.ProcessEnv, fetch: FetchLike, lines: unknown[]): Promise<Array<Record<string, any>>> {
  const runtime = await import(pathToFileURL(join(process.cwd(), "assets", "mcp-bridge.mjs")).href) as { runMCPBridge(options: Record<string, unknown>): Promise<void> };
  const input = new PassThrough(), output = new PassThrough(); let text = "";
  output.on("data", chunk => { text += chunk; });
  const done = runtime.runMCPBridge({ client: "codex", env, input, output, fetchImpl: fetch });
  input.end(lines.map(line => JSON.stringify(line)).join("\n") + "\n");
  await done;
  return text.trim().split("\n").filter(Boolean).map(line => JSON.parse(line));
}

test("bridge keeps the server usable offline and turns tool failures into visible errors", async () => {
  const env = await home(); await connected(env, "codex", "https://api.sandbase.ai/v1/mcp");
  const offline = fakeFetch(() => connectTimeout());
  const [init, list, call] = await bridge(env, offline.fetch, [{ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18" } }, { jsonrpc: "2.0", id: 2, method: "tools/list" }, { jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "sandbase_discover", arguments: { q: "x" } } }]);
  assert.equal(init!.result.protocolVersion, "2025-06-18"); assert.match(init!.result.instructions, /unreachable/);
  assert.ok(list!.result.tools.some((tool: { name: string }) => tool.name === "sandbase_discover"));
  assert.equal(call!.result.isError, true); assert.match(call!.result.content[0].text, /unreachable from this machine \(api\.sandbase\.ai: connection timed out\).*sandbase doctor/);

  // When the single host answers, live tool results and server errors are
  // mapped to isError with an actionable hint; the live tools/list is cached.
  const mixed = fakeFetch(call => call.method === "tools/list" ? { body: { result: { tools: [{ name: "sandbase_discover", description: "live" }] } } } : call.method === "tools/call" && (call.params as { name: string }).name === "sandbase_account" ? { status: 402, body: '{"error":"API key spending limit exceeded"}' } : { body: { error: { code: -32603, message: "capability call failed" } } });
  const [listed, failed, broke] = await bridge(env, mixed.fetch, [{ jsonrpc: "2.0", id: 1, method: "tools/list" }, { jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "sandbase_run", arguments: {} } }, { jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "sandbase_account", arguments: {} } }]);
  assert.equal(listed!.result.tools[0].description, "live");
  assert.equal(failed!.result.isError, true); assert.match(failed!.result.content[0].text, /capability call failed\. The upstream provider failed\. Retry once/);
  assert.equal(broke!.result.isError, true); assert.match(broke!.result.content[0].text, /spending limit.*console\/keys.*\(402: API key spending limit exceeded\)/);

  const cachedOffline = await bridge(env, offline.fetch, [{ jsonrpc: "2.0", id: 9, method: "tools/list" }]);
  assert.equal(cachedOffline[0]!.result.tools[0].description, "live", "offline tools/list serves the last live list");
});

function resetAfterSend(): Error { const error = new TypeError("fetch failed") as TypeError & { cause?: unknown }; error.cause = { code: "ECONNRESET" }; return error; }

test("a paid run interrupted after sending is never retried (double-bill guard)", async () => {
  const env = await home(); await connected(env);
  const { fetch, calls } = fakeFetch(() => resetAfterSend());
  const result = await cli("run", ["sandbase_paid", "-i", "{}", "-j"], env, fetch);
  assert.equal(result.code, 1);
  assert.equal(calls.filter(call => call.method === "tools/call").length, 1, "no second sandbase_run");
  assert.match(JSON.parse(result.out).error.message, /may have started a run/);
});

test("HTTP 5xx on the single host is reported, not retried across hosts", async () => {
  const env = await home(); await connected(env);
  const paid = fakeFetch(() => ({ status: 502, body: "<html>bad gateway</html>" }));
  const failed = await cli("balance", [], env, paid.fetch);
  assert.equal(failed.code, 1); assert.equal(paid.calls.length, 1); assert.match(failed.err, /\[UPSTREAM\].*HTTP 502/);
});

test("completed runs with output null fetch tasks/result and never write null", async () => {
  const env = await home(); await connected(env, "codex", "http://127.0.0.1:9/v1/mcp");
  let fetchedTask = false;
  const { fetch } = fakeFetch(call => call.method === "tasks/result" ? (fetchedTask = true, { body: { result: { structuredContent: { status: "completed", output: [{ url: "https://cdn.test/a.png" }] } } } }) : toolResult({ run_id: "pred_n", status: "completed", output: null }));
  const file = join(env.HOME!, "out.json");
  const result = await cli("runs", ["get", "-r", "pred_n", "-o", file, "-j"], env, fetch);
  assert.equal(result.code, 0); assert.ok(fetchedTask);
  assert.deepEqual(JSON.parse(await readFile(file, "utf8")), [{ url: "https://cdn.test/a.png" }]);
  const empty = fakeFetch(call => call.method === "tasks/result" ? { body: { result: { task: { status: "working" } } } } : toolResult({ run_id: "pred_e", status: "completed", output: null }));
  const file2 = join(env.HOME!, "never.json");
  const none = JSON.parse((await cli("runs", ["get", "-r", "pred_e", "-o", file2, "-j"], env, empty.fetch)).out);
  assert.equal(none.output_file, undefined); await assert.rejects(readFile(file2, "utf8"), /ENOENT/);
});

test("unknown statuses keep polling, plain-text sync results complete, server run_failed exits 1 with run id", async () => {
  const env = await home(); await connected(env, "codex", "http://127.0.0.1:9/v1/mcp");
  const queued = fakeFetch(() => toolResult({ prediction_id: "pred_q", status: "IN_QUEUE" }));
  const q = await cli("run", ["sandbase_fal", "-i", "{}"], env, queued.fetch);
  assert.equal(q.code, 0); assert.match(q.out, /Next: sandbase runs get -r pred_q -w/);
  const text = fakeFetch(() => ({ body: { result: { content: [{ type: "text", text: "hello world" }], isError: false } } }));
  const plain = await cli("run", ["sandbase_llm", "-i", "{}"], env, text.fetch);
  assert.equal(plain.code, 0); assert.match(plain.out, /Status: completed/); assert.match(plain.out, /hello world/);
  const failed = fakeFetch(() => ({ body: { result: { content: [{ type: "text", text: "The run failed: bad prompt" }], structuredContent: { error: { code: "run_failed", message: "The run failed: bad prompt", hint: "Fix the arguments" }, run_id: "pred_f" }, isError: true } } }));
  const f = JSON.parse((await cli("run", ["sandbase_video", "-i", "{}", "-j"], env, failed.fetch)).out);
  assert.equal(f.status, "failed"); assert.equal(f.run_id, "pred_f"); assert.match(f.error, /bad prompt/);
});

test("failures after a run started keep the run id; an unwritable -o fails before spending", async () => {
  const env = await home(); await connected(env, "codex", "http://127.0.0.1:9/v1/mcp");
  const { fetch, calls } = fakeFetch(call => (call.params as { name?: string }).name === "sandbase_run" ? toolResult({ prediction_id: "pred_k", status: "running" }) : connectTimeout());
  const lost = JSON.parse((await cli("run", ["sandbase_video", "-i", "{}", "-w", "-j"], env, fetch)).out);
  assert.equal(lost.run_id, "pred_k"); assert.match(lost.error.hint, /sandbase runs get -r pred_k -w/);
  const before = calls.length;
  const bad = await cli("run", ["sandbase_video", "-i", "{}", "-o", join(env.HOME!, "missing-dir", "x.json")], env, fetch);
  assert.equal(bad.code, 2); assert.match(bad.err, /nothing was run/); assert.equal(calls.length, before);
});

test("auth wording beats not-found wording; service runs print their idempotency key; keys can come from stdin", async () => {
  const env = await home(); await connected(env, "codex", "http://127.0.0.1:9/v1/mcp");
  const denied = fakeFetch(() => ({ body: { error: { code: -32600, message: "API key not found" } } }));
  const auth = await cli("balance", [], env, denied.fetch);
  assert.match(auth.err, /\[TOOL_ERROR\]/); assert.match(auth.err, /Sign in again/);
  const svc = fakeFetch(() => toolResult({ service_id: "svc_demo", run_id: "run_1", status: "accepted" }));
  const service = await cli("run", ["svc_demo", "-i", '{"input":"hi"}'], env, svc.fetch);
  assert.match(service.out, /Idempotency key: cli-/);
  const out: string[] = [];
  const code = await runAgentCommand("keys", ["add", "-k", "-"], { env, out: text => void out.push(text), err: () => {}, stdin: async () => "sb-live-abcdefghijklmnopqrstuvwxyz\n" });
  assert.equal(code, 0); assert.doesNotMatch(out.join(""), /abcdefghijklmnop/);
  assert.equal((await resolveEndpoint({}, env)).credential, "sb-live-abcdefghijklmnopqrstuvwxyz");
});

test("bridge never replays sandbase_run, keeps the handshake alive on 5xx, and advertises a static offline list", async () => {
  const env = await home(); await connected(env, "codex", "https://api.sandbase.ai/v1/mcp");
  const reset = fakeFetch(call => call.url.includes("api.sandbase.ai") ? resetAfterSend() : toolResult({ status: "completed" }));
  const [run] = await bridge(env, reset.fetch, [{ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "sandbase_run", arguments: { name: "x", arguments: {} } } }]);
  assert.equal(run!.result.isError, true); assert.match(run!.result.content[0].text, /Do not call sandbase_run again yet/);
  assert.equal(reset.calls.length, 1);
  const down = fakeFetch(() => ({ status: 503, body: "" }));
  const [init, list] = await bridge(env, down.fetch, [{ jsonrpc: "2.0", id: 1, method: "initialize", params: {} }, { jsonrpc: "2.0", id: 2, method: "tools/list" }]);
  assert.equal(init!.result.capabilities.tools.listChanged, false);
  assert.ok(list!.result.tools.some((tool: { name: string }) => tool.name === "sandbase_run_cancel"));
});

test("setup refreshes the bridge and SandBase-owned Skills but leaves edited Skills alone", async () => {
  const env = await home();
  const previous = { HOME: process.env.HOME, SANDBASE_HOME: process.env.SANDBASE_HOME };
  process.env.HOME = env.HOME; process.env.SANDBASE_HOME = env.SANDBASE_HOME;
  try {
    const { createHash } = await import("node:crypto");
    const { setup } = await import("../src/commands.js");
    const { FileCredentialStore } = await import("../src/credentials/store.js");
    const old = "---\nname: sandbase\nversion: 0.1.0\n---\n<!-- sandbase-cli-managed: sandbase -->\nold\n";
    const claudeDir = join(env.HOME!, ".claude", "skills", "sandbase"); await mkdir(claudeDir, { recursive: true });
    await writeFile(join(claudeDir, "SKILL.md"), old);
    await writeFile(join(claudeDir, ".sandbase-managed.json"), JSON.stringify({ owner: "sandbase-cli", client: "claude-code", sha256: createHash("sha256").update(old).digest("hex") }));
    const kiroDir = join(env.HOME!, ".kiro", "skills", "sandbase"); await mkdir(kiroDir, { recursive: true });
    await writeFile(join(kiroDir, "SKILL.md"), `${old}user edit\n`);
    await writeFile(join(kiroDir, ".sandbase-managed.json"), JSON.stringify({ owner: "sandbase-cli", client: "kiro", sha256: createHash("sha256").update(old).digest("hex") }));
    await connected(env);
    const lines: string[] = [];
    assert.equal(await setup(new FileCredentialStore(env.SANDBASE_HOME!), line => void lines.push(line)), true);
    assert.match(lines.join("\n"), /bridge: status=updated/); assert.match(lines.join("\n"), /claude-code: skill=updated/); assert.match(lines.join("\n"), /kiro: skill=modified/);
    const refreshedSkill = await readFile(join(claudeDir, "SKILL.md"), "utf8");
    const packageVersion = JSON.parse(await readFile(join(process.cwd(), "package.json"), "utf8")).version;
    assert.equal(/^version: (.+)$/m.exec(refreshedSkill)?.[1], packageVersion);
    assert.match(await readFile(join(kiroDir, "SKILL.md"), "utf8"), /user edit/);
  } finally { for (const [key, value] of Object.entries(previous)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; } }
});

test("upload posts the file as multipart to /v1/upload with the connected credential and prints the URL", async () => {
  const env = await home(); await connected(env);
  const file = join(env.HOME!, "photo.png"); await writeFile(file, Buffer.from([0x89, 0x50, 0x4e, 0x47]));
  const seen: Array<{ url: string; authorization: string | undefined; body: unknown }> = [];
  const fetch: FetchLike = async (url, init) => { seen.push({ url, authorization: init.headers.authorization, body: init.body }); return { ok: true, status: 200, headers: { get: () => "application/json" }, text: async () => JSON.stringify({ url: "https://cdn.example/uploads/x.png", type: "image/png", size: 4 }) }; };
  const text = await cli("upload", [file], env, fetch);
  assert.equal(text.code, 0); assert.match(text.out, /URL: https:\/\/cdn\.example\/uploads\/x\.png/); assert.match(text.out, /Anyone with the URL/);
  assert.equal(seen[0]!.url, "https://api.sandbase.ai/v1/upload"); assert.equal(seen[0]!.authorization, "Bearer test-credential-value");
  const form = seen[0]!.body as FormData; const part = form.get("file") as File;
  assert.equal(part.name, "photo.png"); assert.equal(part.type, "image/png"); assert.equal(part.size, 4);
  const json = await cli("upload", [file, "-j"], env, fetch);
  assert.equal(JSON.parse(json.out).url, "https://cdn.example/uploads/x.png");
  assert.equal(uploadUrlFor("https://www.sandbase.ai/v1/mcp"), "https://www.sandbase.ai/v1/upload");
});
test("upload rejects unsupported, missing and oversized files before any request, and explains a scope 403", async () => {
  const env = await home(); await connected(env);
  let calls = 0;
  const denied: FetchLike = async () => { calls++; return { ok: false, status: 403, headers: { get: () => "application/json" }, text: async () => '{"error":{"code":"insufficient_scope","message":"API key scope does not allow this request"}}' }; };
  const doc = join(env.HOME!, "notes.pdf"); await writeFile(doc, "x");
  assert.equal((await cli("upload", [doc], env, denied)).code, 2);
  assert.equal((await cli("upload", [join(env.HOME!, "missing.png")], env, denied)).code, 2);
  assert.equal((await cli("upload", [], env, denied)).code, 2);
  const big = join(env.HOME!, "big.gif"); await writeFile(big, Buffer.alloc(20 * 1024 * 1024 + 1));
  const tooBig = await cli("upload", [big], env, denied);
  assert.equal(tooBig.code, 2); assert.match(tooBig.err, /limit is 20 MB/);
  assert.equal(calls, 0);
  const png = join(env.HOME!, "a.png"); await writeFile(png, "x");
  const scope = await cli("upload", [png], env, denied);
  assert.equal(scope.code, 1); assert.match(scope.err, /FORBIDDEN/); assert.match(scope.err, /SANDBASE_API_KEY/); assert.match(scope.err, /never paste/);
});

test("upload follows SANDBASE_MCP_URL, maps 402/404, and rejects a response without a URL", async () => {
  const env: NodeJS.ProcessEnv = { ...(await home()), SANDBASE_MCP_URL: "https://www.example.test/v1/mcp" }; await connected(env);
  const png = join(env.HOME!, "a.png"); await writeFile(png, "x");
  const urls: string[] = [];
  const reply = (status: number, body: string): FetchLike => async url => { urls.push(url); return { ok: status < 300, status, headers: { get: () => "application/json" }, text: async () => body }; };
  const limit = await cli("upload", [png, "-j"], env, reply(402, '{"error":"API key spending limit exceeded"}'));
  assert.equal(limit.code, 1); assert.equal(JSON.parse(limit.out).error.code, "SPENDING_LIMIT");
  assert.equal(urls[0], "https://www.example.test/v1/upload");
  const missing = await cli("upload", [png, "-j"], env, reply(404, "not found"));
  assert.equal(JSON.parse(missing.out).error.code, "NOT_FOUND"); assert.doesNotMatch(missing.out, /v1\/mcp/);
  const empty = await cli("upload", [png, "-j"], env, reply(200, "{}"));
  assert.equal(JSON.parse(empty.out).error.code, "INVALID_RESPONSE");
});
test("Files lists what a run produced, not every URL inside data results", () => {
  assert.deepEqual(generatedFiles([{ url: "https://cdn/x.mp4", content_type: "video/mp4" }]), ["https://cdn/x.mp4"]);
  // Media entries carry any number of extra fields; a marker is what identifies a file.
  assert.deepEqual(generatedFiles([{ url: "https://cdn/1.png", content_type: "image/png", file_name: "1.png", file_size: 12, width: 1024, height: 1024, seed: 7, nsfw: false }]), ["https://cdn/1.png"]);
  assert.deepEqual(generatedFiles([{ url: "https://example.com/page", markdown: "# hi", html: "<h1>hi</h1>" }]), []);
  // content_type is only present when the server could infer it from the URL.
  assert.deepEqual(generatedFiles([{ url: "https://cdn/abc123?token=x" }]), ["https://cdn/abc123?token=x"]);
  // One caption entry must not hide the file, and a long run is truncated, not dropped.
  assert.deepEqual(generatedFiles([{ url: "https://cdn/a.mp4", content_type: "video/mp4" }, { text: "caption" }]), ["https://cdn/a.mp4"]);
  assert.equal(generatedFiles(Array.from({ length: 25 }, (_, i) => ({ url: `https://cdn/${i}.png`, content_type: "image/png" }))).length, 20);
  assert.deepEqual(generatedFiles({ urls: ["https://example.com/a", "https://example.com/b"] }), []);
  assert.deepEqual(generatedFiles({ output: { url: "https://example.com/page", markdown: "x" } }), []);
  assert.deepEqual(generatedFiles("https://cdn/a.png"), ["https://cdn/a.png"]);
  assert.deepEqual(generatedFiles({ images: [{ url: "https://cdn/1.png" }, { url: "https://cdn/2.png" }], seed: 3 }), ["https://cdn/1.png", "https://cdn/2.png"]);
  assert.deepEqual(generatedFiles({ video: { url: "https://cdn/v.mp4" } }), ["https://cdn/v.mp4"]);
  assert.deepEqual(generatedFiles({ result: { url: "https://example.com/page", markdown: "x" } }), []);
  const tweets = [{ id: "1", text: "hi", user: { avatar: "https://pbs/a.jpg" }, media: [{ url: "https://video/1.mp4" }] }];
  assert.deepEqual(generatedFiles(tweets), []);
  assert.deepEqual(generatedFiles({ text: "see https://x.com" }), []);
});

test("free model denials preserve the exact ID and do not recommend switching to paid models", async () => {
  const env = await home(); await connected(env);
  for (const reply of [
    { status: 402, body: '{"error":"insufficient credit"}' },
    { status: 503, body: "Service unavailable" },
    { body: { result: { isError: true, structuredContent: { error: { code: "insufficient_balance", message: "insufficient balance", hint: "Top up now" } } } } },
    { body: { error: { code: -32603, message: "insufficient funds" } } },
  ]) {
    for (const command of ["run", "inspect"] as const) {
      const { fetch, calls } = fakeFetch(() => reply);
      const args = ["deepseek/demo:free", ...(command === "run" ? ["-i", "{}"] : []), "-j"];
      const result = await cli(command, args, env, fetch);
      assert.equal(result.code, 1);
      assert.equal(calls.length, 1);
      assert.match(result.out, /:free/);
      assert.doesNotMatch(result.out, /top up|console\/billing/i);
      assert.match(result.out, reply.status === 503 ? (command === "run" ? /run history/ : /did not submit/) : /eligibility/);
    }
  }
  const { fetch } = fakeFetch(() => ({ status: 402, body: '{"error":"API key spending limit exceeded"}' }));
  const limited = await cli("inspect", ["demo/model:free", "-j"], env, fetch);
  assert.equal(JSON.parse(limited.out).error.code, "SPENDING_LIMIT");
});

test("inspect accepts one exact ID and offers snapshot recovery before sign-in", async () => {
  const env = await home();
  const { fetch, calls } = fakeFetch(() => toolResult({ name: "demo/x:free", inputSchema: {} }));
  const help = await cli("inspect", ["--help"], env, fetch);
  assert.equal(help.code, 0);
  assert.match(help.out, /Usage: sandbase inspect/);
  assert.match(help.out, /:free/);
  assert.doesNotMatch(help.out, /sandbase upload/);
  for (const args of [[], ["a", "b"], ["-n", "a", "b"], ["--name=a", "--name=b"], ["--bad"]]) {
    const result = await cli("inspect", [...args, "-j"], env, fetch);
    assert.equal(result.code, 2);
    assert.equal(JSON.parse(result.out).error.code, "USAGE");
  }
  for (const value of ["MODEL_ID", "<model_id|tool_name>", "https://example.org/?private-value", "`demo/x private-value`"]) {
    const result = await cli("inspect", ["--name", value, "-j"], env, fetch);
    assert.equal(result.code, 2);
    assert.equal(JSON.parse(result.out).error.code, "USAGE");
    assert.match(result.out, /exa\/search/);
    assert.doesNotMatch(result.out + result.err, /private-value/);
  }
  const missing = await cli("inspect", ["demo/x:free", "-j"], env, fetch);
  assert.equal(missing.code, 1);
  assert.match(JSON.parse(missing.out).error.hint, /connect.*sandbaseai.github.io\/cli\/catalog/);
  assert.equal(calls.length, 0);
  await connected(env, "codex", "http://127.0.0.1:9/v1/mcp");
  assert.equal((await cli("inspect", ["-n", "demo/x:free"], env, fetch)).code, 0);
  assert.match(JSON.stringify(calls), /demo\/x:free/);
  for (const [value, expected] of [["“demo/x:free”", "demo/x:free"], ["`demo/x:free`", "demo/x:free"], ["「sandbase_demo_x」", "sandbase_demo_x"]] as const) {
    calls.length = 0;
    assert.equal((await cli("inspect", [value], env, fetch)).code, 0);
    assert.ok(JSON.stringify(calls).includes(JSON.stringify(expected)));
  }
});

test("malformed API keys never replace saved credentials or fall back to another identity", async () => {
  const env = await home();
  const fetch = fakeFetch(() => { throw new Error("unexpected network request"); }).fetch;
  const saved = await cli("keys", ["add", "-k", " demo-original\r\n"], env, fetch);
  assert.equal(saved.code, 0);
  for (const key of ["demo\nsecond", "Bearer demo", "demo\u200bkey", "  "]) {
    const invalid = await cli("keys", ["add", "-k", key], env, fetch);
    assert.notEqual(invalid.code, 0);
    assert.doesNotMatch(invalid.err + invalid.out, /demo|second/);
    await assert.rejects(resolveEndpoint({}, { ...env, SANDBASE_API_KEY: key }), /Invalid API key/);
    assert.equal((await resolveEndpoint({}, env)).credential, "demo-original");
  }
  assert.equal((await resolveEndpoint({}, { ...env, SANDBASE_API_KEY: " demo-env\r\n" })).credential, "demo-env");
});

test("balance shows shared API calls, distinguishes zero from unknown and preserves JSON", async () => {
  const env = await home();
  const { fetch, calls } = fakeFetch(() => toolResult({}));
  assert.match((await cli("balance", ["-h"], env, fetch)).out, /Usage: sandbase balance.*[\s\S]*free_api_quota.remaining/);
  assert.equal(calls.length, 0);
  await connected(env);
  for (const remaining of [18, 0, undefined, -1, 101, "0"]) {
    const account = { balance: "2.5", free_api_quota: { daily_limit: 100, remaining, resets_at: "2026-12-28T00:00:00Z" } };
    const mock = fakeFetch(() => toolResult(account));
    const result = await cli("balance", [], env, mock.fetch);
    assert.equal(result.code, 0);
    assert.match(result.out, /Balance: \$2.5 USD/);
    assert.match(result.out, /resets 2026-12-28T00:00:00Z/);
    assert.ok(result.out.includes(remaining === 18 || remaining === 0 ? remaining + " of 100 calls remaining" : "remaining unknown"));
    assert.equal(result.out.includes("may be billed"), remaining === 0);
    assert.deepEqual(JSON.parse((await cli("balance", ["--json"], env, mock.fetch)).out), JSON.parse(JSON.stringify(account)));
  }
  assert.doesNotMatch((await cli("balance", [], env, fetch)).out, /Free data API quota/);
});

test("inspect distinguishes shared allowance from remaining calls", async () => {
  const env = await home();
  await connected(env);
  for (const limit of [50, 0, null]) {
    const { fetch } = fakeFetch(() => toolResult({ pricing: { free_quota: { daily_limit: limit } } }));
    const result = await cli("inspect", ["exa/search"], env, fetch);
    assert.equal(result.code, 0);
    assert.equal(result.out.includes("50 calls/day shared"), limit === 50);
    assert.equal(result.out.includes("sandbase balance"), limit === 50);
  }
});

test("Chinese discovery retries one empty task with identical filters and clean JSON", async () => {
  const env = await home();
  await connected(env, "codex", "http://127.0.0.1:9/v1/mcp");
  const found = { count: 1, data: [{ name: "exa/search" }] };
  for (const json of [true, false]) {
    const { fetch, calls } = fakeFetch(call => toolResult((call.params?.arguments as { q: string }).q === "web search"
      ? found : { count: 0, data: null }));
    const result = await cli(json ? "search" : "discover", ["网页搜索", "--vendor", "exa", "-t", "api", "-l", "3", ...(json ? ["-j"] : [])], env, fetch);
    assert.equal(result.code, 0);
    assert.deepEqual(calls.map(c => c.params), ["网页搜索", "web search"].map(q => ({
      name: "sandbase_discover", arguments: { q, vendor: "exa", type: "api", limit: 3 },
    })));
    if (json) assert.deepEqual(JSON.parse(result.out), found);
    else assert.match(result.out, /网页搜索.*web search[\s\S]*exa\/search/);
  }
});

test("discovery keeps native matches, unrecognized phrases, warnings and original empty hints", async () => {
  const env = await home();
  await connected(env, "codex", "http://127.0.0.1:9/v1/mcp");
  const empty = { count: 0, data: [], hints: ["original"] };
  for (const [query, response, expected] of [
    ["文生图", { count: 1, data: [{ name: "native" }] }, 1],
    ["网页搜索 exa", empty, 1], ["网页搜索", { ...empty, warnings: ["partial"] }, 1],
    ["图生视频", empty, 2],
  ] as const) {
    let first = true;
    const { fetch, calls } = fakeFetch(() => {
      const value = first ? response : { ...empty, hints: ["retry"] };
      first = false;
      return toolResult(value);
    });
    const result = await cli("search", [query, "--json"], env, fetch);
    assert.deepEqual(JSON.parse(result.out), response);
    assert.equal(calls.length, expected);
  }
});

test("free API search filters a single live batch before limiting, without matching paid names", async () => {
  const env = await home();
  await connected(env, "codex", "http://127.0.0.1:9/v1/mcp");
  const eligible = { name: "app-store/search", pricing: { free_quota: { daily_limit: 100 } } };
  const rows = [{ name: "freelancer/search" }, { ...eligible, status: "coming_soon" },
    ...[0, -1, "100", null].map(daily_limit => ({ name: "invalid", pricing: { free_quota: { daily_limit } } })),
    eligible, { ...eligible, name: "other" }];
  for (const query of ["免费 API", "免费接口", "free APIs", "Free API"]) {
    const { fetch, calls } = fakeFetch(() => toolResult({ data: rows, count: rows.length, warnings: ["partial"] }));
    const result = await cli("search", [query, "--vendor", "app-store", "-l", "1", "-j"], env, fetch);
    assert.equal(result.code, 0);
    assert.deepEqual(calls.map(c => c.params), [{ name: "sandbase_discover", arguments: { type: "api", vendor: "app-store", limit: 100 } }]);
    const parsed = JSON.parse(result.out);
    assert.deepEqual(parsed.data, [eligible]);
    assert.equal(parsed.count, 1);
    assert.equal(parsed.scanned, rows.length);
    assert.deepEqual(parsed.warnings, ["partial"]);
    assert.match(result.out, /sandbase balance/);
  }
});

test("quota search distinguishes missing sign-in, incompatible type and an empty batch", async () => {
  const env = await home();
  const { fetch, calls } = fakeFetch(() => toolResult({ count: 1, data: [{ name: "paid" }] }));
  assert.equal((await cli("search", ["免费API", "-t", "llm"], env, fetch)).code, 2);
  assert.match((await cli("discover", ["free API"], env, fetch)).err, /catalog\/#filters=q=free\+API/);
  assert.equal(calls.length, 0);
  await connected(env, "codex", "http://127.0.0.1:9/v1/mcp");
  const empty = await cli("search", ["免费额度"], env, fetch);
  assert.match(empty.out, /本批结果.*[\s\S]*超额可能收费/);
  assert.doesNotMatch(empty.out, /paid/);
});

test("free denials show request UTC and only a validated request ID without a retry", async () => {
  const env = await home();
  const credential = "abcdef0123456789abcdef0123456789";
  env.SANDBASE_API_KEY = credential;
  const valid = "a1234567-1234-1234-1234-123456789abc";
  for (const id of [valid, null, "private-value", credential.toUpperCase(), "a".repeat(65)]) {
    for (const json of [true, false]) {
      let calls = 0;
      const result = await cli("inspect", ["demo/x:free", ...(json ? ["-j"] : [])], env, async () => {
        calls++;
        return { ok: false, status: 402, text: async () => "insufficient credit private-value",
          headers: { get: name => name === "x-request-id" ? id : "private-header" } };
      });
      assert.equal(calls, 1);
      assert.equal(result.code, 1);
      const hint = json ? JSON.parse(result.out).error.hint : result.err;
      if (json) {
        const utc = hint.match(/UTC (.{19})/)[1] + "+00:00";
        assert.deepEqual(JSON.parse(result.out).error.free_model_trace, id === valid ? { utc, request_id: valid } : { utc });
      }
      assert.match(hint, /UTC \d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z/);
      assert.ok(hint.includes(id === valid ? "request ID " + valid : "request ID unavailable"));
      assert.doesNotMatch(result.out + result.err, /private-|abcdef0123456789|top up/i);
    }
  }
});

test("runs rejects ambiguous IDs and unused list arguments before fetching", async () => {
  const env = await home();
  const { fetch, calls } = fakeFetch(() => toolResult({}));
  for (const args of [
    ["get"], ["get", "<run_id>"], ["get", "r1", "r2"], ["get", "-r", "r1", "r2"],
    ["get", "-r", "r1", "--run=r2"], ["get", "--id=r1", "-r", "r2"], ["list", "r1"],
  ]) {
    const result = await cli("runs", [...args, "-j"], env, fetch);
    assert.equal(result.code, 2);
    const { error } = JSON.parse(result.out);
    assert.equal(error.code, "USAGE");
    assert.match(error.hint, /sandbase runs list/);
    assert.doesNotMatch(result.out, /r1|r2/);
  }
  const help = await cli("runs", ["get", "--help"], env, fetch);
  assert.match(help.out, /sandbase runs get -r pred_abc123 -w -o result.json/);
  assert.doesNotMatch(help.out, /sandbase upload/);
  assert.equal(calls.length, 0);
});

test("runs get accepts a single positional or flagged ID for a read-only lookup", async () => {
  const env = await home();
  await connected(env, "codex", "http://127.0.0.1:9/v1/mcp");
  const { fetch, calls } = fakeFetch(() => toolResult({ status: "running" }));
  for (const args of [["r1"], ["--run=r1"], ["-r", "r1"], ["--id", "r1"]]) {
    const result = await cli("runs", ["get", ...args, "-j"], env, fetch);
    assert.equal(result.code, 0);
    assert.equal(JSON.parse(result.out).run_id, "r1");
  }
  assert.equal(calls.length, 4);
  for (const call of calls) assert.equal((call.params as { name: string }).name, "sandbase_run_get");
});

test("an interrupted first lookup keeps the requested target and output options", async () => {
  const env = await home();
  await connected(env, "codex", "http://127.0.0.1:9/v1/mcp");
  const { fetch } = fakeFetch(() => connectTimeout());
  const file = join(env.HOME!, "a result.json");
  const result = await cli("runs", ["get", "r1", "--client", "codex", "--service", "svc_test", "-w", "--timeout", "12", "-o", file, "-j"], env, fetch);
  const lost = JSON.parse(result.out);
  assert.equal(lost.run_id, "r1");
  assert.equal(lost.error.code, "NETWORK");
  assert.ok(lost.error.hint.includes(`sandbase runs get -r r1 --service svc_test -w --timeout 12 -o '${file}' --client codex -j`));
  assert.doesNotMatch(lost.error.hint, /already started/);
  const once = await cli("runs", ["get", "r1"], env, fetch);
  assert.match(once.err, /Retry the lookup with .sandbase runs get -r r1`/);
  await assert.rejects(readFile(file), /ENOENT/);
});

test("pending runs keep the unsaved output path and client in the next step", async () => {
  const env = await home();
  await connected(env, "codex", "http://127.0.0.1:9/v1/mcp");
  const { fetch } = fakeFetch(() => toolResult({ status: "running" }));
  const file = join(env.HOME!, "my result.json");
  const result = await cli("runs", ["get", "r2", "--client", "codex", "-o", file], env, fetch);
  assert.ok(result.out.includes(`sandbase runs get -r r2 -w -o '${file}' --client codex`));
  assert.doesNotMatch(result.out, /Saved output/);
  await assert.rejects(readFile(file), /ENOENT/);
});

test("web search API phrases fall back only on empty discovery", async () => {
  const env = await home();
  await connected(env, "codex", "http://127.0.0.1:9/v1/mcp");
  for (const [q, alias] of [["网页搜索接口", "web search"], ["联网搜索 API", "web search"],
    ["Exa 搜索", "exa/search"], ["Exa Search API", "exa/search"]] as const) {
    const { fetch, calls } = fakeFetch(() => toolResult({ count: 0, data: [] }));
    await cli("search", [q, "-t", "api"], env, fetch);
    assert.deepEqual(calls.map(c => (c.params?.arguments as { q: string }).q), [q, alias]);
  }
});

test("guest discovery links retain only public task and vendor presets", async () => {
  const env = await home();
  const { fetch, calls } = fakeFetch(() => toolResult({ count: 0, data: [] }));
  for (const [args, query, type] of [
    [["Exa 搜索", "-t", "api"], "exa/search", "api"],
    [["Exa Search API"], "exa/search", null],
    [["网页搜索接口", "--vendor", "EXA", "-t", "api"], "web-search vendor:exa", "api"],
    [["--vendor", "exa"], "vendor:exa", null],
    [["免费接口", "--vendor", "youtube"], "free API vendor:youtube", null],
    [["private query", "--vendor", "openai"], "vendor:openai", null],
    [["web search", "--vendor", "exa&private"], "web-search", null],
  ] as const) {
    const result = await cli("search", [...args, "-j"], env, fetch);
    const hint = JSON.parse(result.out).error.hint;
    const filters = new URLSearchParams(hint.split("#filters=")[1]);
    assert.equal(filters.get("q"), query);
    assert.equal(filters.get("type"), type);
    assert.doesNotMatch(result.out, /private/);
    if (args.join(" ").includes("private")) assert.match(hint, /omitted/);
  }
  assert.equal(calls.length, 0);
  await connected(env, "codex", "http://127.0.0.1:9/v1/mcp");
  const none = await cli("search", ["web search", "--vendor", "exa"], env, fetch);
  assert.match(none.out, /#filters=q=web-search\+vendor%3Aexa/);
});

test("upstream failures distinguish inspection from submission and expose safe diagnostics", async () => {
  const env = await home();
  env.SANDBASE_API_KEY = "abcdef0123456789abcdef0123456789";
  const valid = "a1234567-1234-1234-1234-123456789abc";
  for (const command of ["run", "inspect"] as const) {
    for (const id of [valid, "private-header", env.SANDBASE_API_KEY]) {
      let calls = 0;
      const result = await cli(command, ["taobao/search/items", ...(command === "run" ? ["-i", "{}"] : []), "-j"], env, async () => {
        calls++;
        return { ok: false, status: 503, text: async () => "private-body",
          headers: { get: name => name === "x-request-id" ? id : null } };
      });
      assert.equal(calls, 1);
      const { error } = JSON.parse(result.out);
      assert.equal(error.code, "UPSTREAM");
      assert.match(error.message, /HTTP 503/);
      assert.match(error.hint, command === "run" ? /sandbase runs list/ : /did not submit/);
      assert.equal(error.upstream_trace.request_id, id === valid ? id : undefined);
      assert.ok(Number.isFinite(Date.parse(error.upstream_trace.utc)));
      assert.doesNotMatch(result.out + result.err, /private-|abcdef0123456789|free_model_trace/);
    }
  }
  const bad = fakeFetch(() => ({ status: 400, body: '{"message":"invalid parameter"}' }));
  const invalid = await cli("run", ["taobao/search/items", "-i", "{}", "-j"], env, bad.fetch);
  assert.match(JSON.parse(invalid.out).error.message, /HTTP 400.*invalid parameter/);
  assert.doesNotMatch(invalid.out, /upstream_trace|Service unavailable/);
  const { fetch, calls } = fakeFetch(() => ({ body: { result: { isError: true,
    structuredContent: { error: { code: "upstream_error", message: "private-body" }, run_id: "run_saved" } } } }));
  const result = await cli("run", ["1688/search/by-image", "-i", "{}"], env, fetch);
  assert.equal(calls.length, 1);
  assert.match(result.err, /run_saved/);
  assert.match(result.err, /sandbase runs get -r run_saved/);
  assert.doesNotMatch(result.err, /private-body/);
});

test("upstream lookup uses the effective credential and never submits twice", async () => {
  const env = await home();
  await connected(env, "cursor");
  for (const runId of [undefined, "run_123", "bad id", "--help", "RUN_ID"]) {
    const { fetch, calls } = fakeFetch(() => runId
      ? { body: { result: { isError: true, structuredContent: { error: { code: "upstream_error" }, run_id: runId } } } }
      : { status: 503, body: "" });
    const result = await cli("run", ["taobao/search/items", "-i", "{}", "--client", "cursor", "-j"], env, fetch);
    const hint = JSON.parse(result.out).error.hint;
    const lookup = runId === "run_123" ? "get -r run_123" : "list";
    assert.ok(hint.includes("`sandbase runs " + lookup + " --client cursor`"), hint);
    assert.equal(calls.length, 1);
  }
  const { fetch } = fakeFetch(() => ({ status: 503, body: "" }));
  const result = await cli("run", ["taobao/search/items", "-i", "{}", "--client", "cursor"], { ...env, SANDBASE_API_KEY: "test-env-key" }, fetch);
  assert.match(result.err, /`sandbase runs list`/);
});
