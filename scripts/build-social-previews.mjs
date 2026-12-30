// Run from repo root with puppeteer-core installed and CHROME_PATH pointing to Chrome.
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";

const puppeteer = createRequire(import.meta.url)("puppeteer-core");
const browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH });
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1200, height: 630 });
  await page.goto(new URL("./social-preview.html", import.meta.url).href);
  await mkdir("docs/assets/social", { recursive: true });
  for (const file of await readdir("docs", { recursive: true })) {
    const name = file.replaceAll("\\", "/");
    if (!name.endsWith("index.html")) continue;
    const html = await readFile("docs/" + file, "utf8");
    const path = name.slice(0, -"index.html".length);
    const card = "assets/social/" + (path.slice(0, -1).replaceAll("/", "-") || "home") + ".png";
    const title = html.match(/property="og:title" content="([^"]+)"/)[1];
    await page.evaluate(({ title, path }) => {
      document.documentElement.lang = path.startsWith("zh/") ? "zh-CN" : "en";
      const h = document.querySelector("h1");
      const text = new DOMParser().parseFromString(title, "text/html").body.textContent;
      const heading = text.split(" | ")[0];
      // Keep Chinese phrases and client names together when wrapping.
      const breaks = {
        "zh/": text.replace(" | ", "\n").replace("连接 ", "连接\n"),
        "zh/windows/": "Windows 安装 SandBase CLI\n解决 PowerShell 脚本和权限错误",
        "zh/sdk-offline/": "离线测试 Python、\nJavaScript 和 Go SDK",
        "zh/catalog/": "按任务或 ID 搜索\nAI 模型和 API",
        "zh/api-key/": "SandBase API Key 无效\n与 HTTP 401 排查指南",
        "zh/api-quota/": "如何查询数据 API\n免费额度和重置时间",
        "zh/search/": "用 SandBase CLI 搜索模型、\n查询 API 价格和必填参数",
        "zh/free-models/": "DeepSeek 免费模型查询\n与 HTTP 402 排查指南",
        "zh/guides/": "MCP 客户端安装、登录\n与工具排错指南",
      };
      h.textContent = breaks[path] ?? (path ? heading.replace(" 接入 SandBase MCP ", "\n接入 SandBase MCP\n") : text);
      document.querySelector("footer span").textContent = "sandbaseai.github.io/cli/" + path;
      h.style.fontSize = "";
      for (let size = 76; (h.offsetHeight > 340 || h.scrollWidth > h.offsetWidth) && size >= 54; size -= 2) h.style.fontSize = size + "px";
      if (h.offsetHeight > 340 || h.scrollWidth > h.offsetWidth || !document.images[0].naturalWidth)
        throw Error("Check preview layout for " + path);
    }, { title, path });
    await page.screenshot({ path: "docs/" + card });
    const updated = html.replace(/((?:og|twitter):image" content="https:\/\/sandbaseai\.github\.io\/cli\/)[^"]+/g, "$1" + card)
      .replace(/(og:image:type" content=")image\/webp/g, "$1image/png")
      .replace(/((?:og|twitter):image:alt" content=")[^"]+/g, (_, prefix) => prefix + title);
    if (updated !== html) await writeFile("docs/" + file, updated);
  }
} finally {
  await browser.close();
}
