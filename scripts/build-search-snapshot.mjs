// From a fresh sandbaseai/sandbase checkout, run:
// node scripts/build-search-snapshot.mjs ../sandbase/catalog/index.json
import { readFile, writeFile } from "node:fs/promises";
import { gzipSync } from "node:zlib";

const { generated_at, count, models } = JSON.parse(await readFile(process.argv[2], "utf8"));
if (!Number.isFinite(Date.parse(generated_at)) || !Array.isArray(models) || !models.length || models.length !== count) {
  throw new Error("Expected a complete SandBase catalog snapshot");
}
const fields = ["name", "display_name", "type", "vendor", "description", "tags", "price", "record"];
const rows = models.map(row => Object.fromEntries(fields.map(key => [key, row[key]])));
const bytes = gzipSync(JSON.stringify({ generated_at, count, models: rows }), { level: 9 });
await writeFile(new URL("../docs/assets/search-index.json.gz", import.meta.url), bytes);
console.log(generated_at, count, bytes.length);

// Embed only the free subset so even a stalled connection can show dated results.
const free = rows.filter(row => row.name.endsWith(":free"));
const json = JSON.stringify({ scope: "free", generated_at, count: free.length, models: free })
  .replaceAll("<", "\\u003c");
for (const path of ["catalog", "zh/catalog"]) {
  const url = new URL("../docs/" + path + "/index.html", import.meta.url);
  const page = await readFile(url, "utf8");
  const tag = /<script type="application\/json" id="free-index">.*?<\/script>/s;
  if (!tag.test(page)) throw new Error("Missing free-index in " + path);
  await writeFile(url, page.replace(tag, () => '<script type="application/json" id="free-index">' + json + '</script>'));
}
