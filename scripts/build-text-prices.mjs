// node scripts/build-text-prices.mjs ../sandbase/catalog/text-prices.json
import { readFile, writeFile } from "node:fs/promises";

const data = JSON.parse(await readFile(process.argv[2], "utf8"));
if (!Number.isFinite(Date.parse(data.generated_at)) || !Object.keys(data.models).length) throw new Error("Missing text price snapshot");
for (const [id, { tiers }] of Object.entries(data.models)) {
  if (!/^[a-zA-Z0-9][a-zA-Z0-9._:-]*(?:\/[a-zA-Z0-9._:-]+)+$/.test(id) ||
      !tiers.length || tiers[0][0] !== 0 || !tiers.every(([n, a, b], i) =>
        Number.isSafeInteger(n) && (!i || n > tiers[i - 1][0]) &&
        [a,b].every(v => Number.isFinite(v) && v >= 0 && v <= 1e6 && Math.round(v * 1e6) / 1e6 === v))) {
    throw new Error("Invalid model or rate table: " + id);
  }
}
const json = JSON.stringify(data).replaceAll("<", "\\u003c");
for (const path of ["text-cost", "zh/text-cost"]) {
  const file = new URL("../docs/" + path + "/index.html", import.meta.url);
  const html = await readFile(file, "utf8");
  const block = /<script type="application\/json" id="text-prices">.*?<\/script>/s;
  if (!block.test(html)) throw new Error("Missing text price block");
  await writeFile(file, html.replace(block, () => '<script type="application/json" id="text-prices">' + json + '</script>'));
}
