// node scripts/build-text-prices.mjs ../sandbase/catalog/text-prices.json
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";

export async function preparePrices(filePath, expectedDate) {
  const pages = new Map();
  const data = JSON.parse(await readFile(filePath, "utf8"));
  if (expectedDate && expectedDate !== data.generated_at) {
    throw new Error("Catalog and text prices must come from the same snapshot");
  }
  if (!Number.isFinite(Date.parse(data.generated_at)) || !Object.keys(data.models).length) throw new Error("Missing text price snapshot");
  for (const [id, { tiers, doc }] of Object.entries(data.models)) {
    if (!/^[a-zA-Z0-9][a-zA-Z0-9._:-]*(?:\/[a-zA-Z0-9._:-]+)+$/.test(id) ||
        typeof doc !== "string" || !/^docs\/models\/[a-zA-Z0-9._~/-]+\.md$/.test(doc) ||
        doc.split("/").some(part => !part || part === "." || part === "..") ||
        !tiers.length || tiers[0][0] !== 0 || !tiers.every(([n, a, b], i) =>
          Number.isSafeInteger(n) && (!i || n > tiers[i - 1][0]) &&
          [a,b].every(v => Number.isFinite(v) && v >= 0 && v <= 1e6 && Math.round(v * 1e6) / 1e6 === v))) {
      throw new Error("Invalid model or rate table: " + id);
    }
  }
  const json = JSON.stringify(data).replaceAll("<", "\\u003c");
  const mark = await readFile(new URL("../docs/assets/sandbase.svg", import.meta.url));
  const icon = "data:image/svg+xml;base64," + mark.toString("base64");
  for (const path of ["text-cost", "zh/text-cost"]) {
    const file = new URL("../docs/" + path + "/index.html", import.meta.url);
    let html = await readFile(file, "utf8");
    // A standalone calculator must not depend on a sibling assets directory.
    const favicon = /<link rel="icon" [^>]*>/;
    const logo = /(<header><a [^>]+><img src=")[^"]+"/;
    if (!favicon.test(html) || !logo.test(html)) throw new Error("Missing calculator branding");
    html = html.replace(favicon, '<link rel="icon" href="' + icon + '" type="image/svg+xml">')
      .replace(logo, '$1' + icon + '"');
    // Keep saved calculators usable without a network connection.
    for (const [tag, id, asset] of [["style", "guide", "guide.css"], ["script", "calculator", "text-cost.js"]]) {
      const source = await readFile(new URL("../docs/assets/" + asset, import.meta.url), "utf8");
      const pattern = new RegExp('<' + tag + ' id="' + id + '">.*?</' + tag + '>', 's');
      if (!pattern.test(html)) throw new Error("Missing " + id);
      html = html.replace(pattern, () => '<' + tag + ' id="' + id + '">' + source + '</' + tag + '>');
    }
    const block = /<script type="application\/json" id="text-prices">.*?<\/script>/s;
    if (!block.test(html)) throw new Error("Missing text price block");
    pages.set(file, html.replace(block, () => '<script type="application/json" id="text-prices">' + json + '</script>'));
  }
  // The landing pages only need the IDs that the estimator can price.
  const ids = JSON.stringify(Object.keys(data.models));
  for (const lang of ["", "zh/"]) {
    const file = fileURLToPath(new URL("../docs/" + lang + "index.html", import.meta.url));
    const html = await readFile(file, "utf8");
    const marker = /<script type="application\/json" id="text-routes">.*?<\/script>/;
    if (!marker.test(html)) throw new Error("Missing text price routes in " + file);
    pages.set(file, html.replace(marker, () => '<script type="application/json" id="text-routes">' + ids + '</script>'));
  }
  return pages;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  for (const [url, html] of await preparePrices(process.argv[2])) await writeFile(url, html);
}
