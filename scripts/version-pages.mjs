// Run node scripts/version-pages.mjs after editing a shared Pages script or stylesheet.
import { createHash } from "node:crypto";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const docs = fileURLToPath(new URL("../docs/", import.meta.url));
const check = process.argv.includes("--check");
const versions = new Map();
for (const file of await readdir(join(docs, "assets"))) {
  if (!/\.(css|js)$/.test(file)) continue;
  const text = await readFile(join(docs, "assets", file), "utf8");
  const version = createHash("sha256").update(text.replaceAll("\r\n", "\n")).digest("hex").slice(0, 12);
  versions.set(file, version);
}

async function visit(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      await visit(path);
    } else if (entry.name.endsWith(".html")) {
      const html = await readFile(path, "utf8");
      const updated = html.replace(/((?:src|href)="(?:\/cli\/|(?:\.\.\/)*)assets\/([\w.-]+\.(?:js|css)))(?:\?v=[\w.-]+)?"/g,
        (_, prefix, file) => {
          if (!versions.has(file)) throw new Error("Missing asset " + file + " in " + path);
          return prefix + "?v=" + versions.get(file) + '"';
        });
      if (html === updated) continue;
      if (check) {
        console.error("Outdated asset references in " + path + ". Run node scripts/version-pages.mjs");
        process.exitCode = 1;
      } else {
        await writeFile(path, updated);
      }
    }
  }
}

await visit(docs);
