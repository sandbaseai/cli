import { BASE, type Target } from "./types.js";

type Protocol = Target["protocol"];
type Choice = { id: string; price?: string };
const priceUrl = "https://raw.githubusercontent.com/sandbaseai/sandbase/main/catalog/text-prices.json";

// /v1/models supplies logical IDs only. Family filtering narrows suggestions,
// but only an explicit --test verifies that a route supports the wire protocol.
export function compatible(protocol: Protocol, model: string): boolean {
  if (model.length > 256 || !/^[a-zA-Z0-9][\w.-]*\/[a-zA-Z0-9][\w.-]*(?::[\w-]+)?$/.test(model)) return false;
  if (/(?:^|[-/])(?:image|nano-banana|embedding|tts|audio|realtime|guard|transcribe)(?:[-.:]|$)/i.test(model)) return false;
  switch (protocol) {
    case "responses": return /^openai\/(?:gpt-\d|o\d)/.test(model);
    case "messages": return model.startsWith("anthropic/claude-");
    case "gemini": return model.startsWith("google/gemini-") && !model.includes(":");
    case "chat": return true;
  }
}

function object(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

// This public snapshot is optional and never receives authorization headers.
async function prices(): Promise<Map<string, string>> {
  const rates = new Map<string, string>();
  try {
    const response = await fetch(priceUrl, { redirect: "error", signal: AbortSignal.timeout(3500) });
    if (!response.ok) return rates;
    const data: unknown = await response.json();
    if (!object(data) || !object(data.models) || typeof data.generated_at !== "string" ||
        !/^\d{4}-\d{2}-\d{2}T/.test(data.generated_at) || !Number.isFinite(Date.parse(data.generated_at))) return rates;
    for (const [id, row] of Object.entries(data.models)) {
      if (!object(row) || !Array.isArray(row.tiers) || !Array.isArray(row.tiers[0])) continue;
      const [start, input, output] = row.tiers[0];
      if (start !== 0 || ![input, output].every(rate => Number.isFinite(rate) && rate >= 0 && rate <= 1e6)) continue;
      const tier = row.tiers.length > 1 ? ", first tier" : "";
      rates.set(id, `$${input} in / $${output} out per 1M tokens (${data.generated_at.slice(0,10)}${tier})`);
    }
  } catch { /* A missing or stale snapshot must not prevent model selection. */ }
  return rates;
}

async function request(path: string, headers: Record<string, string>, body?: object): Promise<Response> {
  // No retry: a lost response does not mean the model request was not billed.
  const response = await fetch(BASE + path, {
    headers, redirect: "error", signal: AbortSignal.timeout(body ? 60000 : 12000),
    ...(body ? { method: "POST", body: JSON.stringify(body) } : {}),
  }).catch(() => { throw new Error("Could not reach SandBase. Check your network and proxy settings."); });
  if (!response.ok) {
    const hint = [401, 403].includes(response.status) ? " Check SANDBASE_API_KEY and workspace access." : "";
    throw new Error(`SandBase HTTP ${response.status}.${hint}`);
  }
  return response;
}

export async function models(protocol: Protocol, key: string): Promise<Choice[]> {
  const response = await request("/v1/models", { Authorization: `Bearer ${key}` });
  const catalog: unknown = await response.json().catch(() => null);
  if (!object(catalog) || !Array.isArray(catalog.data)) throw new Error("Invalid SandBase model list.");
  const ids = new Set<string>();
  for (const item of catalog.data) {
    if (object(item) && typeof item.id === "string" && compatible(protocol, item.id)) ids.add(item.id);
  }
  const rates = await prices();
  return Array.from(ids, id => {
    const price = rates.get(id);
    return price ? { id, price } : { id };
  });
}

function probe(protocol: Protocol, key: string, model: string): Promise<Response> {
  const prompt = "Reply with just OK.";
  const messages = [{ role: "user", content: prompt }];
  const headers = { "Content-Type": "application/json", Accept: "text/event-stream" };
  const bearer = { ...headers, Authorization: `Bearer ${key}` };
  switch (protocol) {
    case "chat":
      return request("/v1/chat/completions", bearer, { model, messages, stream: true,
        ...(model.startsWith("openai/") ? { max_completion_tokens: 256 } : { max_tokens: 256 }) });
    case "responses":
      return request("/v1/responses", bearer, { model, input: prompt, max_output_tokens: 256, stream: true });
    case "messages":
      return request("/v1/messages", { ...headers, "x-api-key": key, "anthropic-version": "2023-06-01" },
        { model, messages, stream: true, max_tokens: 256 });
    case "gemini":
      return request(`/v1beta/models/${model.slice("google/".length)}:streamGenerateContent?alt=sse`,
        { ...headers, "x-goog-api-key": key },
        { contents: [{ role: "user", parts: [{ text: prompt }] }], generationConfig: { maxOutputTokens: 256 } });
  }
}

function text(value: unknown): boolean {
  return typeof value === "string" && value.trim().length > 0;
}

// Require visible output AND a successful terminal event. Ignore usage-only
// frames and keepalives. Never echo provider payloads, including SSE errors.
function successfulStream(protocol: Protocol, stream: string): boolean {
  let visible = false, ended = false;
  for (const frame of stream.replace(/\r\n?/g, "\n").split("\n\n")) {
    const data = frame.split("\n").filter(line => line.startsWith("data:"))
      .map(line => line.slice(5).trimStart()).join("\n").trim();
    if (!data) continue;
    if (data === "[DONE]") {
      if (protocol === "chat") ended = true;
      continue;
    }
    const event = JSON.parse(data);
    if (!event || event.error || ["error", "response.failed", "response.incomplete"].includes(event.type)) return false;
    switch (protocol) {
      case "chat":
        if (event.choices?.[0]?.finish_reason && event.choices[0].finish_reason !== "stop") return false;
        visible ||= text(event.choices?.[0]?.delta?.content);
        ended ||= event.choices?.[0]?.finish_reason === "stop";
        break;
      case "responses":
        visible ||= event.type === "response.output_text.delta" && text(event.delta);
        if (event.type === "response.completed" && (event.response?.error || event.response?.status !== "completed")) return false;
        ended ||= event.type === "response.completed";
        break;
      case "messages":
        if (event.delta?.stop_reason && event.delta.stop_reason !== "end_turn") return false;
        visible ||= event.type === "content_block_delta" && text(event.delta?.text);
        ended ||= event.type === "message_stop";
        break;
      case "gemini": {
        const candidate = event.candidates?.[0];
        visible ||= candidate?.content?.parts?.some((part: unknown) => object(part) && !part.thought && text(part.text)) === true;
        ended ||= candidate?.finishReason === "STOP";
      }
    }
  }
  return visible && ended;
}

export async function testModel(protocol: Protocol, key: string, model: string): Promise<void> {
  if (!compatible(protocol, model)) throw new Error("Incompatible model for this protocol.");
  const response = await probe(protocol, key, model);
  try {
    if (successfulStream(protocol, await response.text())) return;
  } catch { /* Malformed or interrupted stream. */ }
  throw new Error(`No complete text stream from SandBase (${protocol}). Check model compatibility before retrying.`);
}
