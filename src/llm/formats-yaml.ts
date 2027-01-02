import { isDeepStrictEqual as equal } from "node:util";
import { isMap, isNode, isSeq, parseDocument } from "yaml";
import type { FilePlan } from "./types.js";

type Value = Record<string, unknown>;
interface Entry {
  list: string;
  matches(value: Value): boolean;
  item: Value;
  first?: boolean;
}
interface Options {
  fields?: Value;
  entry?: Entry;
  // These fields are seeded only for a newly created document.
  header?: Value;
  exclusive?: string;
  conflict?: string;
}

function document(text = "") {
  const doc = parseDocument(text, { prettyErrors: false });
  if (doc.errors.length || doc.warnings.length || (doc.contents && !isMap(doc.contents))) {
    throw new Error("Expected a valid YAML mapping with unique keys.");
  }
  if (!doc.contents) {
    const empty = parseDocument("{}");
    if (isMap(empty.contents)) empty.contents.flow = false;
    empty.commentBefore = doc.commentBefore || doc.comment;
    return empty;
  }
  return doc;
}

type Doc = ReturnType<typeof document>;
function locate(doc: Doc, { list, matches }: Entry) {
  const sequence = doc.get(list, true);
  if (!sequence) return -1;
  if (!isSeq(sequence)) throw new Error(`Expected a list at ${list}.`);
  let index = -1;
  sequence.items.forEach((item, i) => {
    if (!isMap(item) || !matches(item.toJSON())) return;
    if (index !== -1) throw new Error(`Multiple SandBase entries in ${list}.`);
    index = i;
  });
  return index;
}

function get(doc: Doc, path: (string | number)[]) {
  const node = doc.getIn(path, true);
  return isNode(node) ? node.toJSON() : undefined;
}

function set(doc: Doc, path: string[], value: unknown) {
  for (let i = 1; i < path.length; i++) {
    const parent = doc.getIn(path.slice(0, i), true);
    if (parent && !isMap(parent)) throw new Error("Cannot edit a non-mapping YAML section.");
  }
  if (value === undefined) doc.deleteIn(path);
  else doc.setIn(path, doc.createNode(value));
}

function restore(doc: Doc, original: Doc, applied: Doc, path: string[]) {
  if (equal(get(original, path), get(applied, path))) return;
  if (!equal(get(doc, path), get(applied, path))) throw new Error(`Edited field: ${path.join(".")}. Resolve before undoing.`);
  set(doc, path, get(original, path));
  for (let i = path.length - 1; i > 0; i--) {
    const parent = path.slice(0, i);
    const node = doc.getIn(parent, true);
    if (original.hasIn(parent) || !isMap(node) || node.items.length) break;
    doc.deleteIn(parent);
  }
}

export function yamlPlan(path: string, { fields = {}, entry, header, exclusive, conflict }: Options): FilePlan {
  return {
    path,
    apply(before) {
      const doc = document(before);
      if ((conflict && doc.hasIn(conflict.split("."))) ||
          (exclusive && doc.hasIn(exclusive.split(".")) && !equal(get(doc, exclusive.split(".")), fields[exclusive]))) {
        throw new Error("The SandBase provider already exists. Choose a different profile or remove the conflict.");
      }
      if (isMap(doc.contents) && !doc.contents.items.length && header) {
        for (const [key, value] of Object.entries(header)) set(doc, [key], value);
      }
      for (const [key, value] of Object.entries(fields)) set(doc, key.split("."), value);
      if (entry) {
        const index = locate(doc, entry);
        if (index !== -1) {
          if (!equal(get(doc, [entry.list, index]), entry.item)) {
            throw new Error(`Conflicting SandBase entry in ${entry.list}.`);
          }
        } else {
          if (!doc.has(entry.list)) set(doc, [entry.list], []);
          const list = doc.get(entry.list, true);
          if (!isSeq(list)) throw new Error("Expected a YAML list.");
          const node = doc.createNode(entry.item);
          if (entry.first) list.items.unshift(node);
          else list.items.push(node);
        }
      }
      return doc.toString({ lineWidth: 0 });
    },
    revert(before, installed, current) {
      if (current === installed) return before;
      const original = document(before), applied = document(installed), doc = document(current);
      if (entry && locate(original, entry) === -1) {
        const index = locate(doc, entry);
        if (index < 0 || !equal(get(doc, [entry.list, index]), entry.item)) {
          throw new Error(`The SandBase entry in ${entry.list} was edited. Resolve before undoing.`);
        }
        doc.deleteIn([entry.list, index]);
        const list = doc.get(entry.list, true);
        if (!original.has(entry.list) && isSeq(list) && !list.items.length) doc.delete(entry.list);
      }
      for (const key of Object.keys(fields)) restore(doc, original, applied, key.split("."));
      // Retain a generated document header if the user subsequently added other entries.
      return doc.toString({ lineWidth: 0 });
    },
  };
}
