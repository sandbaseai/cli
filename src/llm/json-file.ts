import { isDeepStrictEqual as same } from "node:util";
import { applyEdits, modify, parse, parseTree, type Node, type ParseError } from "jsonc-parser";
import JSON5 from "json5";
import type { FilePlan } from "./types.js";

export type ObjectMap = Record<string, unknown>;
export type Change = [keys: string[], value: unknown];
export function isMap(value: unknown): value is ObjectMap {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

// jsonc-parser edits the first occurrence of a key, whereas JSON.parse
// consumers use the last. Never report success for such ambiguous files.
function checkKeys(node: Node) {
  if (node.type === "object") {
    const names = new Set<string>();
    for (const prop of node.children ?? []) {
      const key = prop.children?.[0]?.value;
      if (names.has(key) || key === "__proto__") throw new Error("Ambiguous or unsafe JSON keys in configuration.");
      names.add(key);
    }
  }
  for (const child of node.children ?? []) checkKeys(child);
}

// JSON5.parse coalesces duplicate keys before calling its reviver. In a
// valid JSON5 document every colon outside strings/comments starts exactly
// one member. A mismatch after normalization means some members were lost,
// including nested duplicates with differently escaped spellings.
function countMembers(source: string): number {
  let count = 0;
  for (let i = 0; i < source.length; i++) {
    const c = source[i];
    if (c === "'" || c === '"') {
      while (++i < source.length && source[i] !== c) {
        if (source[i] === "\\") i++;
      }
    } else if (source.startsWith("//", i)) {
      while (++i < source.length && !/[\n\r\u2028\u2029]/.test(source[i]!)) { /* skip */ }
    } else if (source.startsWith("/*", i)) {
      const end = source.indexOf("*/", i + 2);
      if (end === -1) throw new Error("Unterminated JSON5 comment.");
      i = end + 1;
    } else if (c === ":") count++;
  }
  return count;
}

function read(input: string | undefined, json5: boolean) {
  let text = input?.trim() ? input : "{}\n";
  const errors: ParseError[] = [];
  let doc: unknown = parse(text, errors, { allowTrailingComma: true });
  if (errors.length) {
    if (!json5) throw new Error("Invalid JSON or JSONC configuration. Fix the file before retrying.");
    try {
      doc = JSON5.parse(text);
      const normalized = JSON.stringify(doc, null, 2) + "\n";
      if (!same(doc, JSON.parse(normalized)) || countMembers(text) !== countMembers(normalized)) throw new Error();
      text = normalized;
    } catch { throw new Error("Invalid or unsupported JSON5 configuration."); }
  }
  if (!isMap(doc)) throw new Error("Expected a JSON object as the configuration root.");
  checkKeys(parseTree(text, [], { allowTrailingComma: true })!);
  return { text, doc };
}

export function lookup(doc: ObjectMap, keys: string[]): unknown {
  let node: unknown = doc;
  for (const key of keys) {
    if (node === undefined) return;
    if (!isMap(node)) throw new Error("Configuration conflicts with an expected object.");
    node = Object.hasOwn(node, key) ? node[key] : undefined;
  }
  return node;
}

function edit(text: string, keys: string[], value: unknown) {
  return applyEdits(text, modify(text, keys, value, {
    formattingOptions: { insertSpaces: true, tabSize: 2, eol: text.includes("\r\n") ? "\r\n" : "\n" },
  }));
}

// Restore only changed fields even if the user has since added settings under
// a section that SandBase created. Never silently discard a conflicting edit.
function restore(text: string, keys: string[], before: unknown, after: unknown, now: unknown): string {
  if (same(before, after)) return text;
  if (same(after, now)) return edit(text, keys, before);
  if (isMap(now) && isMap(after) && (isMap(before) || before === undefined)) {
    const old = before ?? {};
    for (const key of new Set([...Object.keys(old), ...Object.keys(after)])) {
      text = restore(text, [...keys, key], old[key], after[key], now[key]);
    }
    return text;
  }
  // Factory Droid stores providers in a shared list. Remove only our entry,
  // even when the user has reordered, added or edited other entries.
  if (keys.length === 1 && keys[0] === "customModels" && Array.isArray(now) && Array.isArray(after)) {
    const matches = now.filter(item => same(item, after.at(-1)));
    if (matches.length === 1) return edit(text, keys, now.filter(item => item !== matches[0]));
  }
  throw new Error("A SandBase-managed setting was changed. Resolve the conflict before retrying.");
}

export function jsonFile(path: string, changes: (doc: ObjectMap) => Change[], json5 = false): FilePlan {
  return {
    path,
    apply(before) {
      const { text, doc } = read(before, json5);
      let result = text;
      const updates = changes(doc);
      for (const [keys, value] of updates) {
        if (!same(lookup(doc, keys), value)) result = edit(result, keys, value);
      }
      const written = read(result, json5).doc;
      if (updates.some(([keys, value]) => !same(lookup(written, keys), value))) {
        throw new Error("Could not verify all JSON settings.");
      }
      return result;
    },
    revert(original, applied, current) {
      if (current === applied) return original;
      const old = read(original, json5).doc;
      const saved = read(applied, json5).doc;
      const { text, doc } = read(current, json5);
      let result = text;
      for (const key of new Set([...Object.keys(old), ...Object.keys(saved)])) {
        result = restore(result, [key], old[key], saved[key], doc[key]);
      }
      read(result, json5);
      return result;
    },
  };
}
