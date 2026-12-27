(() => {
  const zh = document.documentElement.lang.startsWith("zh");
  const t = (en, cn) => zh ? cn : en;
  const get = id => document.getElementById(id);
  const source = "https://raw.githubusercontent.com/sandbaseai/sandbase/main/catalog/index.json";
  const repo = "https://github.com/sandbaseai/sandbase/blob/main/";
  const aliases = { 网页搜索: "web-search", 网络搜索: "web-search", 聊天: "chat", 对话: "chat",
    文生图: "text-to-image", 图生图: "image-to-image", 文生视频: "text-to-video",
    图生视频: "image-to-video", 语音识别: "speech-to-text", 语音合成: "text-to-speech",
    音乐生成: "text-to-music", 图片编辑: "image-editing" };
  let index, matches, shown;

  function element(tag, text, href) {
    const node = document.createElement(tag);
    node.textContent = text;
    if (href) node.href = href;
    return node;
  }

  function renderMore() {
    for (const item of matches.slice(shown, shown + 15)) {
      const row = element("li", "");
      const price = item.price || {};
      const tokens = price.usd_per_million_tokens;
      let label = item.type + " · " + item.vendor;
      if (Number.isFinite(price.usd_per_call)) label += " · $" + price.usd_per_call + t(" per call", " / 次");
      if (Number.isFinite(tokens?.input) && Number.isFinite(tokens?.output)) {
        label += t(" · USD per million tokens, input / output ", " · 每百万 token 美元价，输入 / 输出 ") + tokens.input + " / " + tokens.output;
      }
      row.append(element("code", item.name), element("div", label));
      if (/^catalog\/models\/[A-Za-z0-9._~/-]+\.json$/.test(item.record) && !item.record.includes("..")) {
        row.append(element("a", t("Schema and pricing", "参数与价格"), repo + item.record));
      }
      if (/^[a-zA-Z0-9][a-zA-Z0-9._:-]*(?:\/[a-zA-Z0-9._:-]+)+$/.test(item.name) &&
          item.name.length <= 160 && !item.name.split("/").some(part => part === "." || part === "..")) {
        row.append(" · ", element("a", t("Inspect with CLI", "用 CLI 查价"), "../?model=" + encodeURIComponent(item.name) + "#inspect"));
      }
      get("results").append(row);
      shown++;
    }
    get("more").hidden = shown >= matches.length;
    get("notice").textContent = matches.length
      ? t("Showing ", "已显示 ") + shown + " / " + matches.length + t(" · Snapshot ", " · 快照 ") + index.generated_at
      : t("No matches. Try fewer words or clear the filters.", "没有匹配项。请减少关键词或清除筛选。");
  }

  function search() {
    const query = get("query").value.trim().toLowerCase();
    const type = get("type").value;
    const free = get("free").checked || query.endsWith(":free") || /(^|\s)(免费|:free\b|free\s+(chat|models?\b))/.test(query);
    const terms = query.replace(/(^|\s)免费(模型)?/g, " ").replace(/(^|\s)free\s+models?\b/g, " ")
      .split(/\s+/).filter(word => word && !(free && ["free", ":free"].includes(word)))
      .map(word => Object.hasOwn(aliases, word) ? aliases[word] : word);
    const exact = [], rest = [];
    for (const item of index.models) {
      if (type && item.type !== type || free && !item.name.endsWith(":free")) continue;
      const title = (item.display_name || "").toLowerCase();
      const name = item.name.toLowerCase();
      const text = [name, title, item.vendor, item.description, ...item.tags].join(" ").toLowerCase();
      if (query === name || query === title) exact.push(item);
      else if (terms.every(term => text.includes(term))) rest.push(item);
    }
    matches = exact.concat(rest);
    shown = 0;
    get("results").replaceChildren();
    renderMore();
  }

  function validate(data) {
    if (!Array.isArray(data?.models) || !data.models.length || typeof data.generated_at !== "string" ||
        !data.models.every(item => typeof item?.name === "string" && Array.isArray(item.tags) &&
          typeof item.record === "string" && typeof item.type === "string" && typeof item.vendor === "string" &&
          (!item.display_name || typeof item.display_name === "string"))) throw new Error();
    return data;
  }

  get("file").onchange = async () => {
    const file = get("file").files[0];
    if (!file) return;
    get("submit").disabled = true;
    get("file").disabled = true;
    get("results").replaceChildren();
    get("more").hidden = true;
    index = null;
    try {
      index = validate(JSON.parse(await file.text()));
      search();
    } catch {
      index = null;
      get("file").value = "";
      get("notice").textContent = t("Choose catalog/index.json from the SandBase ZIP.", "请选择 SandBase 压缩包中的 catalog/index.json。");
    } finally {
      get("submit").disabled = false;
      get("file").disabled = false;
    }
  };

  get("lookup").onsubmit = async event => {
    event.preventDefault();
    if (get("submit").disabled) return;
    if (index) return search();
    get("file").disabled = true;
    get("submit").disabled = true;
    get("notice").textContent = t("Loading the public catalog…", "正在加载公开目录…");
    try {
      const response = await fetch(source, { credentials: "omit", signal: AbortSignal.timeout(25000) });
      if (!response.ok) throw new Error();
      index = validate(await response.json());
      search();
    } catch {
      index = null;
      get("notice").textContent = t("Could not load the catalog. Retry or use the offline instructions below.", "目录加载失败，请重试或使用下方离线命令。");
    } finally {
      get("submit").disabled = false;
      get("file").disabled = false;
    }
  };
  get("more").onclick = renderMore;
})();
