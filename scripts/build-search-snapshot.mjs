// From a fresh sandbaseai/sandbase checkout, run:
// node scripts/build-search-snapshot.mjs ../sandbase/catalog/index.json
import { readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { preparePrices } from "./build-text-prices.mjs";
import { gzipSync } from "node:zlib";

const { generated_at, count, models, free_quota } = JSON.parse(await readFile(process.argv[2], "utf8"));
if (!/^\d{4}-\d{2}-\d{2}T/.test(generated_at) || !Number.isFinite(Date.parse(generated_at)) || !Array.isArray(models) || !models.length || models.length !== count) {
  throw new Error("Expected a complete SandBase catalog snapshot");
}
const names = new Set(models.map(row => row.name));
if (names.size !== count || [...names].some(name => typeof name !== "string" || !name.trim())) {
  throw new Error("Expected a unique nonempty ID for every catalog entry");
}
const outputs = await preparePrices(join(dirname(process.argv[2]), "text-prices.json"), generated_at);
const fields = ["name", "display_name", "type", "status", "vendor", "description", "tags", "price", "required_inputs", "input_rules", "record"];
const rows = models.map(row => Object.fromEntries(fields.map(key => [key, row[key]])));
// Bind the description array to this exact ordered snapshot across deployments.
const revision = createHash("sha256").update(JSON.stringify(rows)).digest("hex");
const meta = { generated_at, count, revision };
const summaries = rows.map(({ description, ...item }) => item);
// Keep the original summary for cached clients. The v2 asset only omits
// paths and titles that the browser can reconstruct byte for byte.
const compact = summaries.map(item => {
  const row = { ...item };
  if (row.record === "catalog/models/" + row.name + ".json") delete row.record;
  const title = row.name.slice(row.name.indexOf("/") + 1).split(/[-_/]/)
    .map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(" ");
  if (row.display_name === row.vendor + " " + title) row.display_name = true;
  return row;
});
const descriptions = rows.map(item => item.description ?? "");
for (const [part, payload] of [["summary", { models: summaries }], ["v2-summary", { models: compact }],
  ["descriptions", { descriptions }]]) {
  const bytes = gzipSync(JSON.stringify({ ...meta, ...payload }), { level: 9 });
  outputs.set(new URL("../docs/assets/search-" + part + ".json.gz", import.meta.url), bytes);
  console.log(part, generated_at, count, bytes.length);
}

// Keep the fallback separate so browsing and ordinary searches never download it.
const constraints = Object.create(null);
const videoSources = new Set([
  "youtube/video-transcript", "youtube/video-transcript-full", "youtube/video-captions",
  "youtube/web-v2/video-captions", "bilibili/transcript", "bilibili/video-caption",
  "bilibili/web/video-subtitle", "douyin/transcript", "tiktok/video-transcript", "tiktok/video-transcript-full"
]);
const mediaOptions = new Set(["duration", "resolution", "aspect_ratio", "quality", "texture_resolution", "generate_audio", "generate_audio_switch", "output_format", "image_number", "num_images", "dynamic_range"]);
const keys = ["type", "items", "required", "anyOf", "oneOf", "enum", "format", "pattern",
  "exclusiveMinimum", "exclusiveMaximum", "multipleOf", "minimum", "maximum", "minLength", "maxLength", "minItems", "maxItems"];
for (const { name, required_inputs, record } of rows) {
  const required = required_inputs ?? [];
  if (!/^catalog\/models\/[a-zA-Z0-9._~/-]+\.json$/.test(record) || record.includes("..")) {
    throw new Error("Invalid model path for " + name);
  }
  const path = join(dirname(process.argv[2]), "..", record);
  const model = JSON.parse(await readFile(path, "utf8"));
  const schema = model.input_schema ?? {};
  if (model.name !== name || JSON.stringify(schema.required ?? []) !== JSON.stringify(required) ||
      required.some(key => !schema.properties?.[key])) {
    throw new Error("Required inputs differ from the index for " + name);
  }
  const fields = required.map(key => schema.properties[key]);
  const optional = Object.entries(schema.properties ?? {}).filter(([key]) => !required.includes(key));
  const compact = JSON.parse(JSON.stringify([required, fields, optional], keys));
  // Preserve media guidance even when a field is conditional.
  function keepFieldDetails(key, field) {
    const { description, default: value } = schema.properties[key];
    if (value != null) field.default = value;
    const example = schema.properties[key].example;
    if (example != null && JSON.stringify(example).length <= 256 &&
        !/cookie|password|secret|token|authorization|api[_-]?key/i.test(key)) field.example = example;
    const source = ["model_url", "imgUrl", "base64_image", "voice_url", "upload_audio_id",
      "mask", "img_pos", "mask_start_seconds", "mask_end_seconds"].includes(key) ||
      (key === "url" && ["google/lens", "yandex/reverse-image"].includes(name)) ||
      (key === "input_url" && name === "sandbase/audio-to-midi") ||
      (videoSources.has(name) && ["id", "url", "videoId", "video_id", "bvid", "aid", "cid", "a_id", "c_id"].includes(key));
    if (source && typeof description === "string") field.description = description;
    if (mediaOptions.has(key)) {
      if (typeof description === "string") field.description = description;
    }
    if (/^(?:(?:first|end|reference|input|human|garment|texture|style|ref|front|back|left|right|top|bottom|left_front|right_front)_)?(audio|image|video)(?:s|_urls?|_references)?$/.test(key) && typeof description === "string") field.description = description;
  }
  required.forEach((key, i) => keepFieldDetails(key, compact[1][i]));
  for (const [key, field] of compact[2]) keepFieldDetails(key, field);
  constraints[name] = compact;
}
outputs.set(new URL("../docs/assets/search-inputs.json.gz", import.meta.url),
  gzipSync(JSON.stringify({ ...meta, constraints }), { level: 9 }));

// Embed the free subset so even a stalled connection can show dated results.
const available = row => row.status !== "coming_soon" && !row.tags?.includes("coming-soon");
const free = rows.filter(row => row.name.endsWith(":free"));
const json = JSON.stringify({ scope: "free", generated_at, count: free.length, models: free })
  .replaceAll("<", "\\u003c");
// Model and keyword lookups can show dated pricing before either network request finishes.
const llms = summaries.filter(item => item.type === "llm");
const quotaRows = summaries.filter(item => available(item) && item.type === "api" && item.price?.free_quota === true);
// Keep the landing page small. Mixed namespaces need exact API IDs.
const namespace = row => row.name.split("/")[0];
const otherNamespaces = new Set(rows.filter(row => row.type !== "api").map(namespace));
const apis = rows.filter(row => row.type === "api");
const routes = JSON.stringify({
  namespaces: [...new Set(apis.map(namespace).filter(name => !otherNamespaces.has(name)))],
  ids: apis.filter(row => otherNamespaces.has(namespace(row))).map(row => row.name)
}).replaceAll("<", "\\u003c");
// A quota tool name must identify exactly one entry in the entire catalog.
const seenTools = new Set();
const ambiguousTools = new Set();
for (const { name } of rows) {
  const tool = "sandbase_" + name.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/_$/, "");
  if (seenTools.has(tool)) ambiguousTools.add(tool);
  seenTools.add(tool);
}
const vendorCounts = new Map();
for (const { vendor } of quotaRows) vendorCounts.set(vendor, (vendorCounts.get(vendor) || 0) + 1);
const labels = new Map(Object.entries({
  Bilibili: "哔哩哔哩", Douyin: "抖音", Kuaishou: "快手", Pipixia: "皮皮虾",
  Toutiao: "今日头条", Weibo: "微博", Xigua: "西瓜视频", Zhihu: "知乎"
}));
for (const zh of [false, true]) {
  const url = new URL("../docs/" + (zh ? "zh/" : "") + "api-quota/index.html", import.meta.url);
  const template = await readFile(url, "utf8");
  const block = /<!-- quota platforms -->[\s\S]*?<!-- end quota platforms -->/;
  if (!block.test(template)) throw new Error("Missing platform markers in " + url);
  const title = zh ? "按平台查找接口" : "Browse APIs by platform";
  const count = zh ? `${vendorCounts.size} 个平台，共 ${quotaRows.length} 个接口` :
    `${quotaRows.length} APIs across ${vendorCounts.size} platforms`;
  const lines = [`<h3>${title}</h3>`, `<p>${count} · ${generated_at.slice(0, 10)}</p>`,
    `<nav class="quota-platforms" aria-label="${title}">`];
  for (const vendor of [...vendorCounts.keys()].sort()) {
    const name = (zh && labels.get(vendor) || vendor).replaceAll("&", "&amp;").replaceAll("<", "&lt;");
    const filter = encodeURIComponent(vendor + " free API");
    lines.push(`<a data-model-link data-fixed-model href="../catalog/#filters=q=${filter}">${name} <span>${vendorCounts.get(vendor)}</span></a>`);
  }
  const eligibility = JSON.stringify({ date: generated_at.slice(0, 10), ids: quotaRows.map(row => row.name),
    vendors: quotaRows.map(row => row.vendor), ambiguousTools: [...ambiguousTools] })
    .replaceAll("<", "\\u003c");
  lines.push("</nav>", '<script type="application/json" id="quota-eligibility">' + eligibility + '</script>');
  const daily = free_quota?.daily_calls_per_org;
  const allowance = Number.isSafeInteger(daily) && daily > 0
    ? (zh ? `每个组织每天共享 ${daily} 次免费调用。` : `Each organization shares ${daily} free calls per day.`)
    : (zh ? "每个组织共享每日免费额度。" : "Each organization shares one daily allowance.");
  const summary = zh
    ? `${count}列入共享额度快照（${generated_at.slice(0, 10)}）。${allowance}超额可能收费。下面两条命令只查资格和剩余次数，不会调用数据 API。`
    : `The ${generated_at.slice(0, 10)} snapshot lists ${count}. ${allowance} Extra calls may be billed. Both commands below are read-only.`;
  const description = zh
    ? `按平台搜索 SandBase 共享免费额度清单中的 ${quotaRows.length} 个数据 API。用 CLI 核实接口资格、组织剩余次数和重置时间，避免超额收费。`
    : `Search ${quotaRows.length} data APIs listed for shared free quota across ${vendorCounts.size} platforms. Check eligibility, remaining calls and reset time with SandBase CLI.`;
  const meta = /(<meta (?:name="(?:twitter:)?description"|property="og:description") content=")[^"]*"/g;
  const intro = /<p id="quota-summary">.*?<\/p>/;
  if (!intro.test(template) || template.match(meta)?.length !== 3) throw new Error("Missing quota summary in " + url);
  outputs.set(url, template.replace(meta, (_, prefix) => prefix + description + '"')
    .replace(intro, () => `<p id="quota-summary">${summary}</p>`)
    .replace(block, () => "<!-- quota platforms -->\n" + lines.join("\n") + "\n<!-- end quota platforms -->"));
}
const quotaJson = JSON.stringify(quotaRows).replaceAll("<", "\\u003c");
const embeddingJson = JSON.stringify(summaries.filter(row => row.type === "embedding")).replaceAll("<", "\\u003c");
const llmJson = JSON.stringify(llms).replaceAll("<", "\\u003c");
// Inline the two small stylesheets to avoid blocking first paint on two requests.
const styles = await Promise.all(["guide", "catalog"].map(name =>
  readFile(new URL("../docs/assets/" + name + ".css", import.meta.url), "utf8")));
const styleBlock = /<style id="catalog-styles">[\s\S]*?<\/style>/;
for (const path of ["catalog", "zh/catalog"]) {
  const url = new URL("../docs/" + path + "/index.html", import.meta.url);
  const template = await readFile(url, "utf8");
  if (!styleBlock.test(template)) throw new Error("Missing catalog styles in " + path);
  const page = template.replace(styleBlock, () => '<style id="catalog-styles">\n' + styles.join("") + '</style>');
  const tag = /<script type="application\/json" id="free-index">.*?<\/script>/s;
  if (!tag.test(page)) throw new Error("Missing free-index in " + path);
  const zh = path.startsWith("zh/");
  const title = zh ? "按任务查看参数示例" : "Explore sample schemas by task";
  const lines = [`<details id="samples" data-generated-at="${generated_at}" data-date="${generated_at.slice(0, 10)}" data-revision="${revision}"><summary>${title} · ${generated_at.slice(0, 10)}</summary>`];
  const tasks = [
    ["web-search", "Web search", "网页搜索"],
    ["text-to-image", "Text to image", "文生图"],
    ["image-to-video", "Image to video", "图生视频"],
    ["text-to-speech", "Text to speech", "文字转语音"],
    ["speech-to-text", "Speech to text", "语音转文字"],
    ["text-to-video", "Text to video", "文生视频"],
    ["image-to-image", "Image to image", "图生图"],
    ["image-to-3d", "Image to 3D", "图生 3D"],
    ["text-to-music", "Text to music", "音乐生成"],
    ["image-editing", "Image editing", "图片编辑"],
    ["chat", "Chat", "聊天"]
  ];
  for (const [tag, en, cn] of tasks) {
    const seen = new Set();
    const selected = rows.filter(row => {
      if (!available(row) || !row.tags.includes(tag) || seen.has(row.vendor) || row.name.endsWith(":free")) return false;
      seen.add(row.vendor);
      return true;
    }).slice(0, 2);
    const exa = rows.find(row => available(row) && row.name === "exa/search");
    if (tag === "web-search" && exa && !selected.includes(exa)) selected.push(exa);
    const hunyuan = rows.find(row => available(row) && row.name === "tencent/hunyuan-3d/3.0/image-to-3d");
    if (tag === "image-to-3d" && hunyuan && !selected.includes(hunyuan)) selected.push(hunyuan);
    for (const { name, type, record, vendor, price, required_inputs } of selected) {
      if (!/^[a-zA-Z0-9._:/-]+$/.test(name) || !/^[a-z]+$/.test(type) ||
          !/^catalog\/models\/[a-zA-Z0-9._~/-]+\.json$/.test(record) || record.includes("..")) {
        throw new Error("Unexpected example path");
      }
      const schema = "https://github.com/sandbaseai/sandbase/blob/main/" + record;
      const inspect = "../?model=" + encodeURIComponent(name) + "#inspect";
      let fields = "";
      if (required_inputs?.length) {
        const encoded = encodeURIComponent(JSON.stringify(constraints[name][1]));
        const optional = encodeURIComponent(JSON.stringify(constraints[name][2]));
        if (encoded.length <= 1024 && optional.length <= 2048) fields = ` data-fields="${encoded}" data-optional="${optional}"`;
      }
      const info = encodeURIComponent(JSON.stringify({ vendor, price, required_inputs }));
      const inspectLabel = zh ? "用 CLI 查价" : "Inspect with CLI";
      lines.push(`<p data-tag="${tag}" data-type="${type}" data-info="${info}"${fields}>${zh ? cn : en} · <a href="${schema}"><code>${name}</code></a> · <a href="${inspect}" aria-label="${inspectLabel} · ${name}">${inspectLabel}</a></p>`);
    }
  }
  lines.push("</details>", '<script type="application/json" id="llm-index">' + llmJson + '</script>');
  lines.push('<script type="application/json" id="embedding-index">' + embeddingJson + '</script>');
  lines.push('<script type="application/json" id="quota-index">' + quotaJson + '</script>');
  const block = /<!-- snapshot examples -->[\s\S]*?<!-- end examples -->/;
  if (!block.test(page)) throw new Error("Missing example markers in " + path);
  const updated = page.replace(block, () => "<!-- snapshot examples -->\n" + lines.join("\n") + "\n<!-- end examples -->");
  outputs.set(url, updated.replace(tag, () => '<script type="application/json" id="free-index">' + json + '</script>'));
}

// Keep the public lower bound in sync with the catalog, including localized grouping.
const root = new URL("../", import.meta.url);
const manifest = JSON.parse(await readFile(new URL("package.json", root), "utf8"));
const previous = manifest.description.match(/Discover ([\d,]+)\+ models and APIs/)?.[1];
if (!previous || count < 1000) throw new Error("Check the catalog size before updating public counts");
const current = (Math.floor(count / 100) * 100).toLocaleString("en-US");
for (const file of [
  "package.json", "server.json", "skills/sandbase/SKILL.md", "skills/sandbase/skill.json",
  "llms-install.md", "docs/llms.txt", "docs/index.html", "docs/zh/index.html",
  "README.md", "README.zh-CN.md", "README.es.md", "README.fr.md", "README.de.md",
  "README.ja.md", "README.ko.md", "README.pt-BR.md"
]) {
  const url = fileURLToPath(new URL(file, root));
  const text = outputs.get(url) ?? await readFile(url, "utf8");
  let output = text;
  if (file.endsWith("/index.html")) {
    // Keep exact counts in search metadata, social descriptions and visible copy.
    const total = count.toLocaleString("en-US");
    const metadata = /[0-9][0-9,]*(?= AI models and APIs| 个模型和 API)/g;
    const counts = /<span data-catalog-count>[\d,]+/g;
    if (text.match(counts)?.length !== 2 || text.match(metadata)?.length !== 5) {
      throw new Error("Missing catalog counts in " + file);
    }
    output = text.replace(metadata, total).replace(counts, '<span data-catalog-count>' + total);
    const date = /<time data-catalog-date datetime="[^"]+">[^<]+<\/time>/g;
    if (output.match(date)?.length !== 1) throw new Error("Missing catalog date in " + file);
    const timestamp = new Date(generated_at).toISOString().replace(".000Z", "Z");
    output = output.replace(date, `<time data-catalog-date datetime="${timestamp}">${timestamp.slice(0, 10)}</time>`);
    const marker = /<script type="application\/json" id="api-routes">.*?<\/script>/;
    if (!marker.test(output)) throw new Error("Missing API routes in " + file);
    output = output.replace(marker, () => '<script type="application/json" id="api-routes">' + routes + '</script>');
  } else {
    const separator = file === "README.fr.md" ? " " : /^README\.(de|pt-BR)\./.test(file) ? "." : ",";
    const before = previous.replaceAll(",", separator);
    if (!text.includes(before)) throw new Error("Missing catalog count in " + file);
    output = text.replaceAll(before, current.replaceAll(",", separator));
  }
  outputs.set(url, output);
}

// Validate both languages and both snapshots before touching deployed assets.
for (const [url, payload] of outputs) await writeFile(url, payload);
