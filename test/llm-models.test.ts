import assert from "node:assert/strict";
import { test } from "node:test";
import { compatible, models, testModel } from "../src/llm/models.js";

const key = "fixture-only";
const claude = "anthropic/claude-sonnet-5";
const gpt = "openai/gpt-5.4-mini";
const gemini = "google/gemini-3.5-flash";
const chat = "deepseek/deepseek-v4.1-flash-1214:free";
const api = "https://api.sandbase.ai";

test("model picker filters unsafe IDs and unrelated model families", () => {
  assert.ok(compatible("chat", chat));
  assert.ok(compatible("responses", gpt));
  assert.ok(!compatible("responses", claude));
  assert.ok(!compatible("messages", gpt));
  assert.ok(!compatible("gemini", "google/gemini-nano-banana-3"));
  assert.ok(!compatible("chat", "google/gemini-3.1-flash-image"));
  for (const model of ["google/gemini-../x", "google/gemini-test?x", "google/gemini-1:generateContent", "google/gemini-x\n"]) {
    assert.ok(!compatible("gemini", model));
  }
});

test("model picker restricts credentials to the SandBase host and marks first-tier prices", async t => {
  const calls: Request[] = [];
  t.mock.method(globalThis, "fetch", async (input: string, init: RequestInit) => {
    calls.push(new Request(input, init));
    if (input.startsWith(api)) return Response.json({ data: [gemini, gpt, claude, gpt, chat].map(id => ({ id })) });
    return Response.json({ generated_at: "2026-12-22T00:00:00Z", models: { [gpt]: { tiers: [[0,1,2],[64000,3,4]] } } });
  });
  assert.deepEqual(await models("responses", key), [{ id: gpt, price: "$1 in / $2 out per 1M tokens (2026-12-22, first tier)" }]);
  assert.equal(calls.length, 2);
  assert.equal(calls[0]?.url, api + "/v1/models");
  assert.equal(calls[0]?.headers.get("authorization"), "Bearer " + key);
  assert.equal(calls[1]?.url, "https://raw.githubusercontent.com/sandbaseai/sandbase/main/catalog/text-prices.json");
  assert.equal(calls[1]?.headers.has("authorization"), false);
  assert.ok(calls.every(c => c.redirect === "error" && c.method === "GET"));
});

test("model picker survives unavailable public prices and deduplicates", async t => {
  t.mock.method(globalThis, "fetch", async (url: string) => {
    if (url.startsWith(api)) return Response.json({ data: [{id: chat}, {}, {id: chat}, null] });
    throw new Error("offline");
  });
  assert.deepEqual(await models("chat", key), [{id: chat}]);
});

function sse(...events: unknown[]): string {
  return events.map(event => `data: ${JSON.stringify(event)}\r\n\r\n`).join("");
}

const protocols = [
  ["responses", gpt, "/v1/responses", "authorization", sse(
    { type: "response.output_text.delta", delta: "OK" }, { type: "response.completed", response: { status: "completed" } })],
  ["chat", chat, "/v1/chat/completions", "authorization", sse(
    { choices: [{ delta: { content: "OK" } }] }) + "data: [DONE]\n\n"],
  ["gemini", gemini, "/v1beta/models/gemini-3.5-flash:streamGenerateContent?alt=sse", "x-goog-api-key", sse(
    { candidates: [{ content: { parts: [{ text: "OK" }] }, finishReason: "STOP" }] })],
  ["messages", claude, "/v1/messages", "x-api-key", sse(
    { type: "content_block_delta", delta: { text: "OK" } }, { type: "message_stop" })],
] as const;

for (const [protocol, model, path, header, events] of protocols) {
  test(`${protocol}: single bounded streaming request and verified output`, async t => {
    const calls: Request[] = [];
    t.mock.method(globalThis, "fetch", async (input: string, init: RequestInit) => {
      calls.push(new Request(input, init));
      return new Response(": keepalive\n\n"+events);
    });
    await testModel(protocol, key, model);
    assert.equal(calls.length, 1);
    const [call] = calls;
    assert.ok(call);
    assert.equal(call.url, api + path);
    assert.equal(call.method, "POST");
    assert.equal(call.redirect, "error");
    assert.equal(call.headers.get(header), (header === "authorization" ? "Bearer " : "") + key);
    const body = await call.json();
    assert.equal(JSON.stringify(body).includes(key), false);
    if (protocol !== "gemini") {
      assert.equal(body.model, model);
      assert.equal(body.stream, true);
    }
    assert.equal(body.max_tokens ?? body.max_output_tokens ?? body.generationConfig?.maxOutputTokens, 256);
  });
}

test("testModel rejects malformed, empty, failed, truncated, and wrong protocol events", async t => {
  const delta = sse({ type: "content_block_delta", delta: { text: "OK" } });
  const streams = [
    `data: ${key}`, delta, sse({ type: "message_stop" }),
    delta + sse({ type: "message_delta", delta: { stop_reason: "max_tokens" } }, { type: "message_stop" }),
    protocols[0][4], delta + sse({ type: "error", error: { message: key } }, { type: "message_stop" }),
  ];
  let next = 0;
  t.mock.method(globalThis, "fetch", async () => new Response(streams[next++]));
  for (const _ of streams) {
    await assert.rejects(testModel("messages", key, claude), { message: /^No complete text stream .+before retrying\.$/ });
  }
  assert.equal(next, streams.length);
});

test("no probe on mismatch, no retry or upstream error disclosure", async t => {
  let calls = 0;
  t.mock.method(globalThis, "fetch", async () => {
    if (++calls === 1) return new Response(key, { status: 401 });
    throw new Error(key);
  });
  await assert.rejects(testModel("messages", key, gpt), /Incompatible/);
  assert.equal(calls, 0);
  await assert.rejects(models("messages", key), { message: "SandBase HTTP 401. Check SANDBASE_API_KEY and workspace access." });
  await assert.rejects(testModel("chat", key, chat), { message: "Could not reach SandBase. Check your network and proxy settings." });
  assert.equal(calls, 2);
});

test("catalog setup prompts only offer IDs accepted by the agent picker", async () => {
  const { readFile } = await import("node:fs/promises");
  const { runInNewContext } = await import("node:vm");
  const script = await readFile("docs/assets/catalog.js", "utf8");
  const source = script.match(/function supportsAgentSetup\(model\) \{[\s\S]*?\n  \}/)?.[0];
  assert.ok(source);
  const offered = runInNewContext("(" + source + ")") as (id: string) => boolean;
  for (const id of [chat, claude, gpt, gemini, "google/gemini-3-pro-image-p",
    "google/gemini-nano-banana-3", "meta/llama-guard-4-12b", "demo/audio", "a/b/c", "demo/bad?x"]) {
    assert.equal(offered(id), compatible("chat", id), id);
  }
});

test("catalog agent examples follow the CLI protocol picker", async () => {
  const { readFile } = await import("node:fs/promises");
  const { runInNewContext } = await import("node:vm");
  const script = await readFile("docs/assets/catalog.js", "utf8");
  const source = script.match(/function agentExamples\(model\) \{[\s\S]*?\n  \}/)?.[0];
  assert.ok(source);
  const examples = runInNewContext("(" + source + ")") as (id: string) => string[];
  for (const id of [chat, claude, gpt, gemini, gemini + ":free", "openai/o3", "openai/other"]) {
    const names = examples(id);
    for (const [name, protocol] of [["Codex", "responses"], ["Claude Code", "messages"],
      ["Gemini CLI", "gemini"], ["OpenCode", "chat"], ["OpenClaw", "chat"]] as const) {
      assert.equal(names.includes(name), compatible(protocol, id), name + " " + id);
    }
  }
});
