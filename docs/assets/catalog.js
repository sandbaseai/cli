(() => {
  const zh = document.documentElement.lang.startsWith("zh");
  const t = (en, cn) => zh ? cn : en;
  const get = id => document.getElementById(id);
  const options = typeof location !== "undefined" && location.search ? new URLSearchParams(location.search) : null;
  const choice = key => options?.getAll(key).length === 1 ? options.get(key) : null;
  const clients = new Set(["codex", "claude-code", "cursor", "windsurf", "gemini-cli", "opencode", "hermes", "openclaw", "cursor-cli", "warp", "kimi-cli", "minimax-code", "rovo", "qwen-code", "kiro", "kiro-cli", "amp", "crush", "iflow-cli", "antigravity", "trae", "qoder", "workbuddy", "pi", "claude-desktop", "cowork", "chatgpt"]);
  const client = choice("client");
  const windows = choice("shell") === "cmd";
  const runnerKey = "sandbase.inspect.npx";
  const cliPrefix = windows ? "sandbase.cmd inspect " : "sandbase inspect ";
  const npxPrefix = (windows ? "npx.cmd" : "npx") + " -y @sandbaseai/cli@latest inspect ";
  function inspectionPrefix() {
    try { return sessionStorage.getItem(runnerKey) === "1" ? npxPrefix : cliPrefix; }
    catch { return cliPrefix; }
  }
  let inspectPrefix = inspectionPrefix();
  const clientFlag = clients.has(client) ? " --client " + client : "";

  function syncRunner(next) {
    if (next === inspectPrefix) return;
    for (const toggle of document.querySelectorAll(".inspect-choice input")) toggle.checked = next === npxPrefix;
    for (const code of document.querySelectorAll("code.inspect-command")) {
      code.textContent = next + code.textContent.slice(inspectPrefix.length);
      code.nextElementSibling.resetFeedback();
    }
    inspectPrefix = next;
  }

  function runnerChoice(name) {
    const label = element("label", "");
    label.className = "inspect-choice";
    const toggle = element("input", "");
    toggle.type = "checkbox";
    toggle.autocomplete = "off";
    toggle.checked = inspectPrefix === npxPrefix;
    toggle.onchange = () => {
      try {
        if (toggle.checked) sessionStorage.setItem(runnerKey, "1");
        else sessionStorage.removeItem(runnerKey);
      } catch { /* The choice still applies to this page. */ }
      syncRunner(toggle.checked ? npxPrefix : cliPrefix);
    };
    const text = t("Use npx without a global install (Node.js 20+)", "用 npx 临时运行（Node.js 20+）");
    toggle.ariaLabel = text + t(" · Applies to all results", " · 适用于全部结果") + " · " + name;
    label.append(toggle, text);
    return label;
  }
  const windowsPython = choice("python") === "py";
  const launcher = windowsPython ? "py -3" : "python3";
  const preferences = [windowsPython && "python=py", windows && "shell=cmd", clients.has(client) && "client=" + client]
    .filter(Boolean).join("&");
  const preference = preferences ? "?" + preferences : "";
  const exampleLanguage = ["js", "go"].includes(choice("lang")) ? choice("lang") : "";
  const exampleChoices = [preferences, exampleLanguage && "lang=" + exampleLanguage].filter(Boolean).join("&");
  let pastedExample, pastedField;
  function matchesReference(reference, item) {
    return reference && (reference.id === item.name ||
      (toolName.test(reference.id) && reference.id === uniqueTool(item)));
  }
  function lookupLauncher(item) {
    return matchesReference(pastedField, item) ? pastedField.launcher : launcher;
  }
  function exampleLink(item) {
    const name = item.name;
    const matches = matchesReference(pastedExample, item);
    const settings = matches ? pastedExample.settings : exampleChoices;
    return "../sdk-offline/?model=" + encodeURIComponent(name) + (settings ? "&" + settings : "") + "#examples";
  }
  function estimateCounts(params) {
    if (!params) return "";
    const counts = new URLSearchParams();
    for (const key of ["input", "output"]) {
      const count = params.get(key);
      if (params.getAll(key).length !== 1 || !/^[0-9]{1,9}$/.test(count) ||
          Number(count) < (key === "input" ? 1 : 0) || Number(count) > 100000000) return "";
      counts.set(key, count);
    }
    return counts.toString();
  }
  const requestCounts = estimateCounts(options);
  const catalogChoices = [exampleChoices, requestCounts].filter(Boolean).join("&");
  const catalogPreference = catalogChoices ? "?" + catalogChoices : "";
  const freeGuide = "../free-models/" + (exampleChoices ? "?" + exampleChoices : "");
  if (windowsPython) {
    const examples = get("offline-examples");
    if (examples) examples.textContent = examples.textContent.replace(/^python3 /gm, "py -3 ");
  }
  if (exampleChoices) {
    // Static examples already contain their own model IDs and fragments.
    // Merge only validated setup choices, just as for dynamic search results.
    const choices = new URLSearchParams(preferences);
    for (const link of document.querySelectorAll('a[href^="../"]:not([lang])')) {
      const params = new URLSearchParams(link.search);
      for (const [key, value] of choices) params.set(key, value);
      if (exampleLanguage && (/\/(?:sdk-offline|search|api-key|text-cost|api-quota|free-models)\/$/.test(link.pathname) || link.pathname === location.pathname.replace(/catalog\/$/, ""))) params.set("lang", exampleLanguage);
      link.search = params.toString();
    }
  }
  const source = "https://raw.githubusercontent.com/sandbaseai/sandbase/main/catalog/index.json";
  const repo = "https://github.com/sandbaseai/sandbase/blob/main/";
  const imageSources = new Set(["bing/reverse-image", "google/lens", "google/reverse-image", "yandex/reverse-image"]);
  const productImages = new Set([
    "alibaba-com/image-search", "channel3/image-search", "1688/search/by-image",
    "1688/search/cross-border-by-image", "channel3-catalog/products-search-by-image",
  ]);
  const imageLookups = new Set([...imageSources, ...productImages, "pinterest/image-search"]);
  const capabilities = {
    "reasoning model": "reasoning", "reasoning models": "reasoning",
    "vision model": "vision", "vision models": "vision",
    "tool calling": "function_calling", "function calling": "function_calling",
    "structured output": "structured_output", "structured outputs": "structured_output",
    "audio input model": "audio_input", "audio input models": "audio_input",
    推理: "reasoning", 推理模型: "reasoning", 深度推理: "reasoning",
    视觉: "vision", 视觉模型: "vision", 图片理解: "vision",
    函数调用: "function_calling", 工具调用: "function_calling",
    结构化输出: "structured_output", 音频输入: "audio_input"
  };
  const embeddingTasks = ["向量", "向量模型", "文本向量", "文本向量化", "文本嵌入", "嵌入模型", "语义搜索", "语义检索",
    "embeddings", "text embedding", "text embeddings", "embedding model", "embedding models", "semantic search"];
  const upscaleTypes = {};
  for (const noun of ["图片", "照片", "图像", "视频"]) {
    for (const task of ["放大", "超分", "超分辨率", "变清晰", "画质增强", "画质修复", "提升清晰度", "提高分辨率"]) {
      upscaleTypes[noun + task] = noun === "视频" ? "video" : "image";
    }
  }
  for (const medium of ["image", "photo", "video"]) {
    const type = medium === "video" ? "video" : "image";
    for (const task of ["super resolution", "super-resolution", "upscaling", "upscaler", "enhancer"]) {
      upscaleTypes[medium + " " + task] = type;
    }
    upscaleTypes["upscale " + medium] = type;
  }
  const mediaCategories = {
    "图片": "image", "图像": "image", "图片模型": "image", "图像模型": "image",
    "视频": "video", "视频模型": "video", "音频": "audio", "音频模型": "audio"
  };
  const families = {
    "可灵": "kwaivgi/kling-", "快手可灵": "kwaivgi/kling-",
    "万相": "alibaba/wan/", "通义万相": "alibaba/wan/",
    "千问": "alibaba/qwen", "通义千问": "alibaba/qwen"
  };
  const dataQueries = {
    "月相": "moon-phase", "月相查询": "moon-phase",
    "日出日落": "sun-moon-day", "日出时间": "sun-moon-day",
    "日落时间": "sun-moon-day", "地震": "earthquake",
    "地震查询": "earthquake", "空气质量": "air-quality",
    "空气质量指数": "air-quality", "天气预报": "weather-forecast",
    "汇率": "exchange-rate", "汇率查询": "exchange-rate",
    "货币换算": "convert-currency",
    "航班状态": "flight-status", "航班动态": "flight-status", "航班查询": "flight-status",
    "机票查询": "google-flights/search", "机票搜索": "google-flights/search",
    "地理编码": "geocode", "地址转经纬度": "geocode",
    "逆地理编码": "reverse-geocode", "经纬度转地址": "reverse-geocode",
    "邮编查询": "lookup-postal-code", "邮政编码查询": "lookup-postal-code",
    "谷歌翻译": "google/translate", "文本翻译": "google/translate",
  };
  const aliases = {
    ...dataQueries,
    ...families,
    ...mediaCategories,
    ...Object.fromEntries(Object.keys(upscaleTypes).map(task => [task, "upscaling"])),
    ...Object.fromEntries(embeddingTasks.map(task => [task, "embedding"])),
    ...capabilities,
    ...Object.fromEntries(
      ["以图搜图", "识图", "反向搜图", "反向图片搜索", "反向图像搜索", "以图找图", "找相似图片", "识图搜索", "视觉搜索"].flatMap(task => [
        ["必应" + task, "bing/reverse-image"], ["bing" + task, "bing/reverse-image"],
        ["谷歌" + task, "google/lens"], ["google" + task, "google/lens"],
      ])
    ),
    "网页全文": "exa/contents", "网页内容提取": "exa/contents", "提取网页正文": "exa/contents",
    "联网问答": "exa/answer", "网页问答": "exa/answer",
    "谷歌地图评论": "google-maps/reviews", "谷歌地图评价": "google-maps/reviews",
    "地图评论": "google-maps/reviews", "地图评价": "google-maps/reviews",
    "谷歌地图搜索": "google-maps/search", "谷歌地图": "google-maps/",
    "商品搜索": "product-search", "搜索商品": "product-search",
    "商品详情": "product-details", "商品评论": "product-reviews", "商品评价": "product-reviews",
    "亚马逊报价": "amazon/offers", "亚马逊商品报价": "amazon/offers",
    "跨平台商品搜索": "channel3/search", "跨平台搜商品": "channel3/search",
    "公众号文章搜索": "wechat-mp/article-search",
    "微信公众号文章搜索": "wechat-mp/article-search",
    "搜公众号文章": "wechat-mp/article-search",
    "微信搜文章": "wechat-search/search-article",
    "微信文章搜索": "wechat-search/search-article",
    "视频号搜索": "wechat-channels/search-video",
    "微信视频号搜索": "wechat-channels/search-video",
    "视频号视频搜索": "wechat-channels/search-video",
    "视频号账号搜索": "wechat-channels/search-account",
    "微信视频号账号搜索": "wechat-channels/search-account",
    "视频号评论": "wechat-channels/v2/video-comments",
    "微信视频号评论": "wechat-channels/v2/video-comments",
    "视频号评论回复": "wechat-channels/v2/video-comments",
    "微信视频号": "wechat-channels/", "视频号": "wechat-channels/",
    "微信公众号": "wechat-mp/", "公众号": "wechat-mp/",
    "微信搜索": "wechat-search/", "微信搜一搜": "wechat-search/",
    "微信视频号详情": "wechat-channels/v2/video-detail", "视频号详情": "wechat-channels/v2/video-detail",
    "图片溯源": "image-source-search", "图片来源": "image-source-search", "查找图片来源": "image-source-search",
    "find image source": "image-source-search", "image source search": "image-source-search",
    "以图搜商品": "product-image-search", "拍照找同款": "product-image-search", "以图找同款": "product-image-search",
    "search products by image": "product-image-search", "product image search": "product-image-search",
    "以图找图": "reverse-image-search", "反向图像搜索": "reverse-image-search",
    "找相似图片": "reverse-image-search", "find similar images": "reverse-image-search",
    "search with image": "reverse-image-search", "视觉搜索": "reverse-image-search",
    "以图搜图": "reverse-image-search",
    "反向搜图": "reverse-image-search",
    "反向图片搜索": "reverse-image-search",
    "识图搜索": "reverse-image-search",
    "reverse image search": "reverse-image-search",
    "visual search": "reverse-image-search", "search by image": "reverse-image-search",
    网页搜索: "web-search", 网络搜索: "web-search",
    搜网页: "web-search", 搜索网页: "web-search", 联网搜索: "web-search", 聊天: "chat", 对话: "chat",
    画图: "text-to-image", 绘图: "text-to-image", 生图: "text-to-image",
    ai绘画: "text-to-image", ai画图: "text-to-image", ai生图: "text-to-image",
    ai绘图: "text-to-image", 绘画: "text-to-image", 作图: "text-to-image",
    文生图: "text-to-image", 图生图: "image-to-image", 文生视频: "text-to-video",
    图生视频: "image-to-video", 语音识别: "speech-to-text", 语音合成: "text-to-speech",
    聊天模型: "chat", 对话模型: "chat", 文字转语音: "text-to-speech", 语音转文字: "speech-to-text",
    音乐生成: "text-to-music", 图片编辑: "image-editing",
    "图像生成": "text-to-image", "文本生成图片": "text-to-image", "文字生成图片": "text-to-image",
    "文字生成视频": "text-to-video", "文本生成视频": "text-to-video",
    "图片生成视频": "image-to-video", "照片生成视频": "image-to-video",
    "图片反推提示词": "image-to-prompt", "视频反推提示词": "video-to-prompt",
    "背景移除": "remove-background", "去除背景": "remove-background", "抠图": "remove-background",
    "去背景": "remove-background", "一键抠图": "remove-background", "图片抠图": "remove-background",
    "照片去背景": "remove-background", "去掉背景": "remove-background", "移除背景": "remove-background",
    "background remover": "remove-background", "remove bg": "remove-background", "remove-bg": "remove-background",
    图片生成: "text-to-image",
    生成图片: "text-to-image",
    视频生成: "text-to-video",
    生成视频: "text-to-video",
    图片转视频: "image-to-video",
    照片转视频: "image-to-video",
    文本转语音: "text-to-speech",
    语音转文本: "speech-to-text",
    音频转文字: "speech-to-text",
    "super resolution": "upscaling", "super-resolution": "upscaling",
    "超分辨率": "upscaling", "超分": "upscaling",
    图片去背景: "remove-background",
    识别图片: "vision",
    图片识别: "vision",
    "3d建模": "3d-modeling",
    "三维建模": "3d-modeling",
    "生成3d模型": "3d-modeling",
    "3d modeling": "3d-modeling",
    "3d modelling": "3d-modeling",
    "3d model generation": "3d-modeling",
    "混元3d": "tencent/hunyuan-3d/",
    "腾讯混元3d": "tencent/hunyuan-3d/",
    "hunyuan3d": "tencent/hunyuan-3d/",
    "多图转3d": "multiview-to-3d",
    "多视图转3d": "multiview-to-3d",
    "多图生3d": "multiview-to-3d",
    图生3d: "image-to-3d",
    图片转3d: "image-to-3d",
    文生3d: "text-to-3d",
    视频剪辑: "video-edit",
    视频延长: "video-extend",
    生成音乐: "text-to-music",
    "视频去背景": "video-background-removal", "视频抠像": "video-background-removal",
    "视频移除背景": "video-background-removal", "视频去除背景": "video-background-removal",
    "video background removal": "video-background-removal", "video background remover": "video-background-removal",
    "remove video background": "video-background-removal", "remove background from video": "video-background-removal",
    "background removal": "remove-background",
    "remove background": "remove-background",
    "image generation": "text-to-image",
    "generate images": "text-to-image",
    "video generation": "text-to-video",
    "generate videos": "text-to-video",
    "speech synthesis": "text-to-speech",
    "虚拟试衣": "virtual-try-on", "虚拟换装": "virtual-try-on", "图片换装": "virtual-try-on",
    "virtual try on": "virtual-try-on", "virtual try-on": "virtual-try-on",
    "图片分割": "image-segmentation", "图像分割": "image-segmentation", "image segmentation": "image-segmentation",
    "图片扩图": "image-outpaint", "扩图": "image-outpaint", "图像扩展": "image-outpaint",
    "image outpainting": "image-outpaint", "zoom out": "image-outpaint",
    "视角调整": "viewpoint-change", "多角度图片": "viewpoint-change", "change viewpoint": "viewpoint-change",
    "图像编辑": "image-editing", "照片编辑": "image-editing",
    "会议转写": "speech-to-text", "会议录音转文字": "speech-to-text", "meeting transcription": "speech-to-text",
    "音频降噪": "audio-denoising", "录音降噪": "audio-denoising", "去除背景噪音": "audio-denoising",
    "audio denoising": "audio-denoising", "noise reduction": "audio-denoising",
    "声音克隆": "voice-cloning", "语音克隆": "voice-cloning", "voice cloning": "voice-cloning",
    "人声分离": "stem-separation", "音轨分离": "stem-separation", "stem separation": "stem-separation",
    "视频配音": "dubbing", "video dubbing": "dubbing",
    "录音转文字": "speech-to-text", "录音转文本": "speech-to-text", "录音转写": "speech-to-text",
    "transcribe recording": "speech-to-text", "recording transcription": "speech-to-text",
    "audio transcription": "speech-to-text", "audio to text": "speech-to-text",
    "audio-to-text": "speech-to-text", "speech recognition": "speech-to-text",
    "语音转写": "speech-to-text", "语音转录": "speech-to-text", "音频转文本": "speech-to-text",
    "video editing": "video-edit",
    "music generation": "text-to-music" };
  const taskTypes = {
    ...Object.fromEntries(Object.keys(dataQueries).map(task => [task, "api"])),
    ...mediaCategories,
    ...Object.fromEntries(embeddingTasks.map(task => [task, "embedding"])),
    ...upscaleTypes,
    "会议转写": "audio", "会议录音转文字": "audio", "meeting transcription": "audio",
    "录音转文字": "audio", "录音转文本": "audio", "录音转写": "audio",
    "transcribe recording": "audio", "recording transcription": "audio",
    "图片去背景": "image", "识别图片": "llm", "图片识别": "llm",
    "background removal": "image", "remove background": "image"};
  // A prompt writer may mention text-to-image without generating images.
  const outputTypes = {
    "virtual-try-on": "image", "image-segmentation": "image", "image-outpaint": "image", "viewpoint-change": "image",
    "text-to-image": "image", "image-to-image": "image",
    "text-to-video": "video", "image-to-video": "video", "remove-background": "image", "video-background-removal": "video" };
  const taggedTasks = new Set(["image-segmentation", "image-outpaint", "virtual-try-on", "viewpoint-change",
    "voice-cloning", "audio-denoising", "stem-separation", "dubbing", "video-background-removal"]);
  const taskTags = new Set(Object.values(aliases));
  let index, matches, shown, localIndex;
  let linkedFilters = false;
  let returnPosition;
  function usingLocalFile() {
    return Boolean(get("file").files?.length || (index && index === localIndex));
  }
  let priceNotice = "";

  function tokenRates(row) {
    const rates = row.price?.usd_per_million_tokens;
    // Text embeddings return vectors. Zero output tokens do not mean a free request.
    if (row.type === "embedding" && rates?.output === 0 && Number.isFinite(rates.input)) return { input: rates.input };
    // Legacy snapshots may include paid media examples with placeholder zeros.
    if (row.type !== "llm" && row.type !== "embedding" && rates?.input === 0 &&
        rates.output === 0 && Number.isFinite(row.price.usd_from) && row.price.usd_from > 0) return;
    return rates;
  }

  function comparePrices(rows) {
    const unit = get("price-sort")?.value;
    if (!unit) return rows;
    const value = row => unit === "call" ? row.price?.usd_per_call : tokenRates(row)?.[unit];
    return rows.filter(row => !isUpcoming(row) && Number.isFinite(value(row)) && value(row) >= 0)
      .sort((a, b) => value(a) - value(b));
  }
  let backup = false;
  let cached = false;

  function element(tag, text, href) {
    const node = document.createElement(tag);
    node.textContent = text;
    if (href) node.href = href;
    return node;
  }

  let copyRevision = 0;
  let clearCopyFeedback;
  function copyButton(label, code, name) {
    const button = element("button", label);
    button.type = "button";
    button.ariaLabel = label + " · " + name;
    button.ariaLive = "polite";
    let timer;
    button.resetFeedback = (nextLabel = label) => {
      label = nextLabel;
      if (clearCopyFeedback === button.resetFeedback) clearCopyFeedback = undefined;
      clearTimeout(timer);
      button.textContent = label;
      button.ariaLabel = label + " · " + name;
    };
    button.onclick = async () => {
      const current = ++copyRevision;
      clearCopyFeedback?.();
      const text = code.textContent;
      let copied = false;
      try {
        await navigator.clipboard.writeText(text);
        copied = true;
      } catch { /* The user can still copy visible text manually. */ }
      if (current !== copyRevision || code.textContent !== text ||
          code.closest("details:not([open])") || !code.getClientRects().length || !button.getClientRects().length) return;
      if (!copied) window.getSelection()?.selectAllChildren(code);
      button.textContent = copied ? t("Copied", "已复制") : t("Copy manually", "请手动复制");
      button.ariaLabel = button.textContent + " · " + name;
      clearCopyFeedback = button.resetFeedback;
      timer = setTimeout(button.resetFeedback, 3000);
    };
    return button;
  }

  function offlineHint(text) {
    const hint = element("p", text + " ");
    hint.append(element("a", t("Download SandBase ZIP", "下载 SandBase ZIP"), "https://github.com/sandbaseai/sandbase/archive/refs/heads/main.zip"),
      element("span", t(" · Extract and open a terminal in sandbase-main (Python 3.9+).",
        " · 解压后在 sandbase-main 目录打开终端（Python 3.9+）。")));
    return hint;
  }

  function mcpName(id) {
    return "sandbase_" + id.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/_$/, "");
  }

  const toolOwners = new WeakMap();
  function uniqueTool(item) {
    if (!index?.models || usingLocalFile() || !item.type || isUpcoming(item)) return;
    let owners = toolOwners.get(index.models);
    if (!owners) {
      owners = new Map();
      for (const row of index.models) {
        const tool = mcpName(row.name);
        owners.set(tool, owners.has(tool) ? null : row.name);
      }
      toolOwners.set(index.models, owners);
    }
    const tool = mcpName(item.name);
    if (owners.get(tool) === item.name) return tool;
  }

  function commands(item, showInputs, agentSetup = false) {
    const launcher = lookupLauncher(item);
    const name = item.name;
    const panel = element("details", "");
    const heading = element("summary", agentSetup ? t("Agent setup and inspection commands", "编程助手配置与查价命令") : showInputs ? t("Input types and inspection commands", "参数类型与查价命令") :
      t("Inspection commands", "查看参数和查价命令"));
    heading.ariaLabel = heading.textContent + " · " + name;
    panel.append(heading);
    if (showInputs) inputDetails(panel, item);
    for (const [hint, text, label] of [
      [t("Offline · Run from the SandBase SDK repository root.", "离线查看参数 · 在 SandBase SDK 仓库根目录运行。"),
        launcher + " examples/python/import_catalog.py --show " + name + " --json", t("Copy Python command", "复制 Python 命令")],
      [usingLocalFile() ? t("Running this command sends the ID to SandBase. Use only public IDs.",
        "执行此命令会将型号发送到 SandBase，请仅用于公开型号。") : t("Current price and inputs · Sign in or use an API key.", "实时价格和参数 · 需登录或使用 API 密钥。"),
        inspectPrefix + name + clientFlag, t("Copy CLI command", "复制 CLI 命令")],
    ]) {
      const code = element("code", text);
      const description = text.startsWith(launcher + " ") ? offlineHint(hint) : element("p", hint);
      if (text.startsWith(launcher + " ")) {
        code.className = "offline-command";
        code.replaceChildren(...text.split(/( +)/).map(part =>
          part.startsWith("--") ? element("span", part) : part));
      }
      if (text.startsWith(inspectPrefix)) {
        code.className = "inspect-command";
        if (item.record && !usingLocalFile()) {
          const path = "../api-key/?model=" + encodeURIComponent(name) + (exampleChoices ? "&" + exampleChoices : "");
          description.append(" ", element("a", t("Set an API key", "设置 API 密钥"), path + "#format"));
        }
        description.append(runnerChoice(name));
      }
      panel.append(description, code, copyButton(label, code, name));
    }
    const tool = uniqueTool(item);
    if (tool) {
      const code = element("code", tool);
      panel.append(element("p", t("MCP tool name · Use with sandbase_inspect to check inputs and pricing.",
        "MCP 工具名 · 可用 sandbase_inspect 查询参数与价格。")), code,
        copyButton(t("Copy tool name", "复制工具名"), code, name));
    }
    return panel;
  }

  function inputType(field, depth = 0) {
    if (!field || depth > 3) return "?";
    const alternatives = field.anyOf || field.oneOf;
    if (!field.type && Array.isArray(alternatives)) return alternatives.map(value => inputType(value, depth + 1)).join(" | ");
    if (Array.isArray(field.type)) return field.type.join(" | ");
    if (field.type === "array" && field.items) return "array<" + inputType(field.items, depth + 1) + ">";
    return field.type || (Array.isArray(field.enum) && field.enum.length ? "enum" : "?");
  }

  function inputLimits(field) {
    const limits = [];
    for (const [low, high, label] of [
      ["minimum", "maximum", t("Value", "数值")],
      ["minLength", "maxLength", t("Characters", "字符数")],
      ["minItems", "maxItems", t("Items", "元素个数")],
    ]) {
      let a = field[low], b = field[high];
      if (low === "minimum") {
        const { exclusiveMinimum: left, exclusiveMaximum: right, multipleOf } = field;
        if (Number.isFinite(left) && (!Number.isFinite(a) || left >= a)) {
          limits.push(label + " > " + left);
          a = undefined;
        }
        if (Number.isFinite(right) && (!Number.isFinite(b) || right <= b)) {
          limits.push(label + " < " + right);
          b = undefined;
        }
        if (Number.isFinite(multipleOf)) limits.push(t("Multiple of " + multipleOf, "必须是 " + multipleOf + " 的倍数"));
      }
      const min = Number.isFinite(a), max = Number.isFinite(b);
      if (min || max) limits.push(label + " " + (min && max ? (a === b ? "= " + a : a + "–" + b)
        : min ? "≥ " + a : "≤ " + b));
    }
    if (field.format) limits.push(t("Format ", "格式 ") + field.format);
    if (field.pattern) limits.push(t("Pattern ", "匹配规则 ") + field.pattern);
    return limits;
  }

  function sampleSchema(item) {
    const samples = get("samples");
    if (!samples?.dataset || (index && index.generated_at !== samples.dataset.generatedAt)) return;
    for (const row of samples.querySelectorAll("[data-fields]")) {
      if (row.querySelector("code").textContent !== item.name) continue;
      const { required_inputs: required } = JSON.parse(decodeURIComponent(row.dataset.info));
      if (JSON.stringify(required) !== JSON.stringify(item.required_inputs ?? [])) return;
      const fields = JSON.parse(decodeURIComponent(row.dataset.fields));
      const optional = JSON.parse(decodeURIComponent(row.dataset.optional || "[]"));
      return { required, properties: Object.fromEntries([...optional, ...required.map((key, i) => [key, fields[i]])]) };
    }
  }

  async function fetchSchema(item, signal) {
    const url = new URL(item.record, source.replace("catalog/index.json", ""));
    const response = await fetch(url.href, {
      credentials: "omit", referrerPolicy: "no-referrer", signal
    });
    if (!response.ok) throw new Error();
    const record = await response.json();
    if (record.name !== item.name ||
        JSON.stringify(record.input_schema?.required ?? []) !== JSON.stringify(item.required_inputs ?? [])) throw new Error();
    return { ...record.input_schema, required: record.input_schema?.required ?? [] };
  }

  let inputSnapshot;
  async function snapshotSchema(item, page) {
    if (!inputSnapshot) {
      const controller = new AbortController();
      // Let download enforce the 25s idle deadline while bytes keep arriving.
      const timer = setTimeout(() => controller.abort(), 90000);
      inputSnapshot = download(assets + "search-inputs.json.gz?v=12", true, controller.signal)
        .then(data => {
          if (data.generated_at !== page.generatedAt || data.revision !== page.revision ||
              !data.constraints) throw new Error("Input snapshot changed");
          return data.constraints;
        }).catch(error => {
          inputSnapshot = null;
          throw error;
        }).finally(() => clearTimeout(timer));
    }
    const entries = await inputSnapshot;
    const [required, fields, optional = []] = entries[item.name];
    if (JSON.stringify(required) !== JSON.stringify(item.required_inputs ?? []) ||
        fields.length !== required.length) throw new Error("Input mismatch");
    return { required, properties: Object.fromEntries([...optional, ...required.map((key, i) => [key, fields[i]])]) };
  }

  async function loadSchema(item, signal, stopped) {
    const page = get("samples")?.dataset;
    const sample = sampleSchema(item);
    if (sample) return { schema: sample, date: page.date };
    const live = async () => {
      if (stopped()) throw new Error("Stopped");
      return { schema: await fetchSchema(item, signal) };
    };
    if (!page?.revision || index?.generated_at !== page.generatedAt ||
        (index.revision && index.revision !== page.revision)) return live();
    const fallback = async () => {
      if (stopped()) throw new Error("Stopped");
      return { schema: await snapshotSchema(item, page), date: page.date };
    };
    if (inputSnapshot) return fallback().catch(live);
    let start;
    const ready = new Promise(resolve => { start = resolve; });
    const timer = setTimeout(start, 1800);
    try {
      return await Promise.any([
        live().catch(error => { start(); throw error; }),
        ready.then(fallback)
      ]);
    } finally {
      clearTimeout(timer);
    }
  }

  const mediaOptions = {
    duration: "时长",
    resolution: "分辨率",
    aspect_ratio: "宽高比",
    quality: "质量",
    texture_resolution: "纹理分辨率",
    generate_audio: "生成音频",
    generate_audio_switch: "生成音频",
    output_format: "输出格式",
    image_number: "图片数量",
    dynamic_range: "动态范围",
    num_images: "图片数量"
  };

  const mediaFields = {
    model_url: "3D 模型文件", imgUrl: "图片网址或引用", base64_image: "Base64 图片",
    voice_url: "声音样本", upload_audio_id: "已上传的音频 ID", mask: "蒙版", img_pos: "图片位置",
    mask_start_seconds: "起始秒数", mask_end_seconds: "结束秒数"
  };

  const videoInputs = {
    "youtube/video-transcript": { id: "视频 ID（也适用于 Shorts）", url: "完整视频链接（支持 Shorts）" },
    "youtube/video-transcript-full": { url: "视频或 Shorts 链接" },
    "youtube/video-captions": { videoId: "视频 ID" },
    "youtube/web-v2/video-captions": { video_id: "视频 ID（推荐）", video_url: "完整视频链接" },
    "bilibili/transcript": { url: "视频链接或 BV 号", cid: "分 P 的数字 ID，默认第一 P" },
    "bilibili/video-caption": { bvid: "BV 号", aid: "视频 AID", cid: "分 P 的 CID" },
    "bilibili/web/video-subtitle": { a_id: "视频 ID", c_id: "视频 CID" },
    "douyin/transcript": { url: "抖音视频完整链接" },
    "tiktok/video-transcript": { url: "TikTok 视频或图集链接" },
    "tiktok/video-transcript-full": { url: "TikTok 视频链接" }
  };

  const travelRoutes = {
    "google-flights/search": ["CDG", "AUS", t("Airport or location code", "机场或地点代码")],
    "naver/flights": ["ICN", "NRT", t("IATA airport or city code", "IATA 机场或城市代码")],
    "skyscanner/flights": ["95673577", "95565041", t("Skyscanner place ID", "Skyscanner 地点 ID")],
    "omio/search": ["376217", "376946", t("Omio place ID", "Omio 地点 ID")]
  };

  function travelDates(name) {
    let keys;
    if (Object.hasOwn(travelRoutes, name)) keys = ["outbound_date", "return_date"];
    else if (["google-hotels/search", "skyscanner/hotels"].includes(name)) keys = ["check_in_date", "check_out_date"];
    else if (name === "google-hotels/price-calendar") keys = ["start_date", "end_date"];
    else if (["sofitel-accor/hotel-prices", "sofitel-accor/hotels-best-offers"].includes(name)) keys = ["date_in", "date_out"];
    else return {};
    // Do calendar arithmetic on the visitor's local date without DST or UTC offsets.
    const today = new Date();
    const future = days => new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate() + days))
      .toISOString().slice(0, 10);
    return { [keys[0]]: future(14), [keys[1]]: future(17) };
  }

  function fieldFilter(keys, lines, item, initial, required) {
    const name = item.name;
    const launcher = lookupLauncher(item);
    const label = element("label", t("Find fields by name", "按名称查找字段"));
    label.className = "field-filter";
    const input = element("input", "");
    input.type = "search";
    input.autocomplete = "off";
    input.autocapitalize = "none";
    input.setAttribute("autocorrect", "off");
    input.spellcheck = false;
    input.ariaLabel = label.textContent + " · " + name;
    const count = element("span", "");
    count.setAttribute("role", "status");
    const normalize = text => text.toLowerCase().replace(/[\s_-]+/g, "");
    const allKeys = keys.concat(required);
    const names = allKeys.map(normalize);
    const correction = element("button", "");
    correction.type = "button";
    correction.hidden = true;
    correction.onclick = () => {
      input.value = correction.value;
      input.oninput();
      input.focus();
    };
    const command = element("code", "");
    command.className = "offline-command";
    const copy = copyButton(t("Copy filtered Python command", "复制筛选后的 Python 命令"), command, name);
    const offline = element("details", "");
    offline.hidden = true;
    const offlineHeading = element("summary", t("Inspect matches offline", "离线查看匹配字段"));
    offlineHeading.ariaLabel = offlineHeading.textContent + " · " + name;
    offline.append(offlineHeading,
      offlineHint(t("Run from the SDK repository root.", "在 SDK 仓库根目录运行。")), command, copy);
    input.oninput = () => {
      // The sticky filter may be far below the start of a long field list.
      const pinned = label.getBoundingClientRect?.().top === 0 && label.isConnected;
      const query = normalize(input.value);
      // Required fields stay visible above the filter, even when they do not match.
      const above = query ? required.filter((_, i) => names[keys.length + i].includes(query)) : [];
      let matches = above.length;
      lines.forEach((line, i) => {
        line.hidden = !names[i].includes(query);
        if (!line.hidden) matches++;
      });
      const close = !matches && query.length >= 4
        ? allKeys.filter((key, i) => nearId(query, names[i]) && /^[a-z][a-z0-9_-]*$/i.test(key)) : [];
      correction.hidden = close.length !== 1;
      correction.value = correction.hidden ? "" : close[0];
      correction.textContent = correction.hidden ? "" : t("Use " + close[0], "改用 " + close[0]);
      correction.ariaLabel = correction.hidden ? "" : correction.textContent + " · " + name;
      // Never copy raw search input into a shell command.
      offline.hidden = !matches || !safeId(name) || !/^[a-z0-9]+$/.test(query);
      copy.resetFeedback();
      command.textContent = offline.hidden ? "" :
        launcher + " examples/python/import_catalog.py --show " + name + " --field " + query + " --json";
      count.textContent = !query ? "" : matches
        ? t(matches + " of " + allKeys.length + " fields", "匹配 " + matches + " / " + allKeys.length + " 项")
        : !correction.hidden ? t("Did you mean " + close[0] + "?", "你要找的是 " + close[0] + " 吗？")
        : t("No matching fields. Clear the filter or try a shorter name.", "没有匹配的字段。清空筛选或输入更短的名称。");
      if (above.length) {
        const hint = above.length <= 2 ? above.join(", ") : String(above.length);
        count.textContent += t(" · Required above: ", " · 上方必填项：") + hint;
      }
      if (pinned) label.parentElement.querySelector("summary")?.scrollIntoView({ block: "start" });
    };
    if (initial) {
      input.value = initial;
      input.oninput();
    }
    label.append(input, count);
    return [label, offline, correction];
  }

  function inputDetails(panel, item) {
    const label = t("Load input types and limits", "加载参数类型和限制");
    const button = element("button", "");
    function setLabel(text) {
      button.textContent = text;
      button.ariaLabel = text + " · " + item.name;
    }
    setLabel(label);
    button.type = "button";
    const status = element("div", "");
    status.setAttribute("role", "status");
    const output = element("div", "");
    const fields = element("div", "");
    output.append(status, fields);
    let active, summary;
    function showFields(open) {
      fields.hidden = !open;
      button.setAttribute("aria-expanded", String(open));
      setLabel(open ? t("Hide inputs", "收起参数") : t("Show inputs", "展开参数"));
      status.textContent = open ? summary : "";
    }
    button.onclick = async () => {
      if (summary) {
        showFields(fields.hidden);
        return;
      }
      if (active) {
        active.abort();
        active = null;
        setLabel(label);
        status.textContent = t("Stopped waiting. Load again to retry.", "已停止等待，可重新加载。");
        return;
      }
      if (usingLocalFile()) return;
      const controller = new AbortController();
      active = controller;
      // Only the live request belongs to this row. Other rows can share the snapshot.
      const stopped = () => active !== controller;
      setLabel(t("Stop waiting", "停止等待"));
      status.textContent = t("Reading the public schema…", "正在读取公开参数说明…");
      const timer = setTimeout(() => controller.abort(), 15000);
      const slow = setTimeout(() => {
        if (!stopped()) status.textContent = t("Still loading. You can inspect another result while you wait.",
          "仍在加载，等待期间可以查看其他结果。");
      }, 4000);
      try {
        const { schema, date } = await loadSchema(item, controller.signal, stopped);
        if (stopped()) return;
        if (!Array.isArray(schema?.required) ||
            JSON.stringify(schema.required) !== JSON.stringify(item.required_inputs ?? [])) throw new Error();
        // Keep the two alternative inputs together, ahead of shopping filters.
        const alternative = item.name === "alibaba-com/image-search" ? "url"
          : item.name === "channel3-catalog/products-search-by-image" ? "base64_image" : "";
        const pair = alternative && !schema.required.length && schema.properties?.image_url && schema.properties[alternative]
          ? ["image_url", alternative] : [];
        const dates = travelDates(item.name);
        const exampleValue = key => Object.hasOwn(dates, key) ? dates[key] : schema.properties[key].example;
        const hasExample = key => {
          const value = exampleValue(key);
          return value != null && JSON.stringify(value).length <= 256 &&
            !/cookie|password|secret|token|authorization|api[_-]?key/i.test(key);
        };
        const jsonExample = (values, key) => {
          const example = element("details", "");
          const title = element("summary", key ? t("JSON example for this field", "此字段的 JSON 示例")
            : t("JSON example for all required fields", "全部必填字段的 JSON 示例"));
          const context = (key || t("Required fields", "必填字段")) + " · " + item.name;
          title.ariaLabel = title.textContent + " · " + context;
          const code = element("code", JSON.stringify(values));
          const body = element("p", "");
          body.append(code);
          example.append(title);
          if (Object.keys(values).some(k => Object.hasOwn(dates, k))) {
            example.append(element("p", t("Sample dates are relative to today. Replace them with your travel dates.",
              "示例日期根据今天自动生成，请替换为实际行程日期。")));
          }
          if (!key) example.append(element("p", t("Replace sample values and check conditional fields before use.",
            "使用前请替换示例值，并核对条件必填项。")));
          example.append(body, copyButton(t("Copy JSON example", "复制 JSON 示例"), code, context));
          return example;
        };
        const renderField = key => {
          const field = schema.properties[key];
          let text = inputType(field);
          const nested = field.type === "array" ? field.items?.required : field.required;
          if (Array.isArray(nested) && nested.length) {
            text += (field.type === "array" ? t(" · Each item requires ", " · 每项必填 ") :
              t(" · Required keys ", " · 对象必填 ")) + nested.join(", ");
          }
          if (field.type === "object" && field.anyOf?.every(option => option.required?.length)) {
            text += t(" · Requires one of ", " · 至少提供一组 ") +
              field.anyOf.map(option => option.required.join(" + ")).join(" / ");
          }
          const line = element("div", "");
          line.className = "input-field";
          const parts = [...inputLimits(field)];
          let description = "";
          const video = videoInputs[item.name];
          const source = video && Object.hasOwn(video, key) ? video[key]
            : Object.hasOwn(mediaFields, key) ? mediaFields[key]
            : key === "url" && ["google/lens", "yandex/reverse-image"].includes(item.name) ? "图片直链"
            : key === "input_url" && item.name === "sandbase/audio-to-midi" ? "音频直链" : "";
          if (source && typeof field.description === "string") {
            if (zh) text += " · " + source;
            description = field.description.trim();
          }
          const mediaOption = Object.hasOwn(mediaOptions, key);
          if (mediaOption) {
            if (zh) text += " · " + mediaOptions[key];
            if (typeof field.description === "string" && field.description.trim()) {
              description = field.description.trim();
            }
          }
          if (field.type === "array") {
            parts.push(t("Use JSON brackets [ ] even for one item", "只有一项也要用 JSON 方括号 [ ]"));
          } else if (field.type === "object") {
            parts.push(t("Use a JSON object { } without surrounding quotes", "用 JSON 对象 { }，外层不要加引号"));
          }
          if (field.type === "array" && field.items) {
            for (const limit of inputLimits(field.items)) parts.push(t("Each item: ", "每项限制：") + limit);
          }
          if (/^(?:(?:first|end|reference|input|human|garment|texture|style|ref|front|back|left|right|top|bottom|left_front|right_front)_)?(audio|image|video)(?:s|_urls?|_references)?$/.test(key) && typeof field.description === "string" &&
              field.description.trim()) {
            const label = key.includes("audio") ? t("Audio input: ", "音频要求（原文）：")
              : key.includes("image") ? t("Image input: ", "图片要求（原文）：")
              : t("Video input: ", "视频要求（原文）：");
            if (zh && key === "human_image_url") parts.push("人物照片网址");
            else if (zh && key === "garment_image_url") parts.push("服装照片网址");
            description = label + field.description.trim();
          }
          if (Object.hasOwn(travelRoutes, item.name)) {
            const [from, to, kind] = travelRoutes[item.name];
            if (key === "departure_id" || key === "arrival_id") {
              parts.push(kind + t(", e.g. ", "，例如 ") + (key === "departure_id" ? from : to));
            } else if (key === "outbound_date") {
              parts.push(t("Future date (YYYY-MM-DD)", "未来日期（YYYY-MM-DD）"));
              if (schema.properties.type && schema.properties.return_date) {
                description = t('For one way, set type to "2". The default round trip requires return_date.',
                  '单程请设 type 为 "2"。默认往返，需填写 return_date。');
              }
            }
          }
          const choice = pair.includes(key);
          if (choice) {
            description = key === "base64_image" ? t("Base64 image without the data: prefix.", "仅填 Base64 图片内容，去掉 data: 前缀。")
              : key === "url" ? t("Alibaba.com product page URL.", "填写 Alibaba.com 商品详情页网址。")
              : alternative === "url" ? t("Public JPG or PNG URL, up to 5 MB.", "填写公开 JPG 或 PNG 图片直链，最大 5 MB。")
              : t("Public product image URL.", "填写公开的商品图片直链。");
          }
          const fieldName = element("strong", key);
          const copy = copyButton(t("Copy", "复制"), fieldName, key + " · " + item.name);
          copy.title = t("Copy field name", "复制字段名");
          line.append(fieldName, element("span", text));
          if (parts.length) line.append(element("span", parts.join(" · ")));
          if (field.default != null) {
            const value = JSON.stringify(field.default);
            const label = t("Default", "默认值");
            if (value.length <= 80) {
              line.append(element("span", label + " " + value));
            } else {
              const details = element("details", "");
              const summary = element("summary", label);
              summary.ariaLabel = label + " · " + key + " · " + item.name;
              details.append(summary, element("p", value));
              line.append(details);
            }
          }
          const choices = field.enum || field.items?.enum;
          if (Array.isArray(choices) && choices.length) {
            const values = choices.map(value => JSON.stringify(value)).join(", ");
            const label = field.enum ? t("Allowed values", "允许值") : t("Allowed per item", "每项允许值");
            if (choices.length <= (mediaOption ? 12 : 6)) {
              line.append(element("span", label + " " + values));
            } else {
              const options = element("details", "");
              const summary = element("summary", label + " (" + choices.length + ")");
              summary.ariaLabel = summary.textContent + " · " + key + " · " + item.name;
              options.append(summary, element("p", values));
              line.append(options);
            }
          }
          if (description) {
            const note = element("span", description);
            note.className = "field-note";
            if (!choice && (mediaOption || source)) note.lang = "en";
            line.append(note);
          }
          if (hasExample(key)) line.append(jsonExample({ [key]: exampleValue(key) }, key));
          line.append(copy);
          return line;
        };
        const rows = schema.required.map(renderField);
        if (rows.length > 1 && !item.input_rules?.length && !Object.hasOwn(travelRoutes, item.name) &&
            schema.required.every(hasExample)) {
          rows.unshift(jsonExample(Object.fromEntries(schema.required.map(key => [key, exampleValue(key)]))));
        }
        const others = pair.concat(Object.keys(schema.properties ?? {}).filter(key => !schema.required.includes(key) && !pair.includes(key)));
        const initial = matchesReference(pastedField, item) ? pastedField.query : "";
        if (others.length) {
          const extra = element("details", "");
          extra.open = !rows.length;
          const heading = pair.length
            ? t("Choose one input: ", "二选一：") + pair.join(t(" or ", " 或 "))
            : t("Other fields, including conditional inputs", "其他参数（含条件必填项）") + " (" + others.length + ")";
          const disclosure = element("summary", heading);
          disclosure.ariaLabel = heading + " · " + item.name;
          extra.append(disclosure);
          const lines = others.map(renderField);
          if (initial || others.length >= 5) {
            if (initial) extra.open = true;
            extra.append(...fieldFilter(others, lines, item, initial, schema.required));
          }
          extra.append(...lines);
          rows.push(extra);
        } else if (initial && rows.length) {
          rows.push(...fieldFilter([], [], item, initial, schema.required));
        }
        if (!rows.length) rows.push(element("p", t("No fields listed. Check the full schema before calling.", "未列出参数，调用前请查看完整说明。")));
        if (date) rows.push(element("p", t("Snapshot · ", "参数快照 · ") + date));
        fields.replaceChildren(...rows, element("p", t("Check the full schema for additional conditions.",
          "其他条件限制请查看完整参数说明。")));
        const count = schema.required.length;
        summary = pair.length ? t(others.length + " fields · Choose one image input", "共 " + others.length + " 项 · 图片输入二选一")
          : !count && others.length
          ? t(others.length + " fields · Check conditional requirements", "共 " + others.length + " 项，请核对条件必填项")
          : t("Required fields: " + count + " · Other fields: " + others.length,
            "必填字段 " + count + " 项 · 其他字段 " + others.length + " 项");
        showFields(true);
      } catch {
        if (stopped()) return;
        status.textContent = t("Could not verify the fields. Open Schema and pricing or retry.",
          "未能核对字段，请查看「参数与价格」或重试。");
        setLabel(label);
      } finally {
        if (!stopped()) active = null;
        clearTimeout(slow);
        controller.abort();
        clearTimeout(timer);
      }
    };
    panel.append(button, output);
  }

  function safeId(name) {
    return /^[a-zA-Z0-9][a-zA-Z0-9._:-]*(?:\/[a-zA-Z0-9._:-]+)+$/.test(name) &&
      name.length <= 160 && !name.split("/").some(part => part === "." || part === "..");
  }

  function textTiers(item) {
    const tiers = item.price?.text_tiers;
    const rates = tokenRates(item);
    if (item.type !== "llm" || !Array.isArray(tiers) || tiers.length < 2 ||
        !tiers.every((tier, i) => Array.isArray(tier) && tier.length === 3 &&
          Number.isSafeInteger(tier[0]) && (i ? tier[0] > tiers[i - 1][0] : tier[0] === 0) &&
          tier.slice(1).every(value => Number.isFinite(value) && value >= 0)) ||
        tiers[0][1] !== rates?.input || tiers[0][2] !== rates?.output) return;
    return tiers;
  }

  function feedbackLink(name, stamp) {
    const issue = new URL("https://github.com/sandbaseai/sandbase/issues/new");
    issue.searchParams.set("template", "catalog-issue.yml");
    issue.searchParams.set("model", name);
    const date = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(stamp) ? " (" + stamp + ")" : "";
    issue.searchParams.set("title", "[catalog] " + name + date);
    const link = element("a", t("Report a catalog error on GitHub", "在 GitHub 反馈目录错误"), issue.href);
    link.setAttribute("rel", "noreferrer");
    return link;
  }

  const capabilityLabels = {
    reasoning: t("Reasoning", "推理"), vision: t("Vision", "视觉"),
    function_calling: t("Tool calling", "函数调用"), structured_output: t("Structured output", "结构化输出"),
    audio_input: t("Audio input", "音频输入")
  };

  function quotaEligible(item) {
    return item.type === "api" && item.price?.free_quota === true && !isUpcoming(item);
  }

  function isUpcoming(item) {
    return item.status === "coming_soon" || item.tags?.includes("coming-soon");
  }

  // Keep the static catalog aligned with compatible("chat", id) in src/llm/models.ts.
  function supportsAgentSetup(model) {
    return model.length <= 256 && /^[a-zA-Z0-9][\w.-]*\/[a-zA-Z0-9][\w.-]*(?::[\w-]+)?$/.test(model) &&
      !/(?:^|[-/])(?:image|nano-banana|embedding|tts|audio|realtime|guard|transcribe)(?:[-.:]|$)/i.test(model);
  }

  // Keep in sync with the CLI picker. Protocol compatibility does not guarantee tool support.
  function agentChoices(model) {
    const choices = [
      ["OpenCode", "opencode"], ["OpenClaw", "openclaw"], ["Aider", "aider"],
      ["Cline CLI", "cline"], ["Continue CLI", "continue"], ["Crush", "crush"],
      ["DeepSeek Harness", "dsh"], ["Factory Droid", "droid"], ["Goose", "goose"],
      ["Hermes", "hermes"], ["Kilo Code", "kilo"], ["MiniMax Mini-Agent", "miniagent"],
      ["Qwen Code", "qwen"]
    ];
    if (/^openai\/(?:gpt-\d|o\d)/.test(model)) choices.unshift(["Codex", "codex"]);
    if (model.startsWith("anthropic/claude-")) choices.unshift(["Claude Code", "claude"]);
    if (model.startsWith("google/gemini-") && !model.includes(":")) {
      choices.unshift(["Gemini CLI", "gemini"], ["Antigravity CLI", "antigravity"]);
    }
    return choices;
  }

  function restoreAgentPreview(target, position, snapshot) {
    if (!position.previewAgent || !snapshot || position.snapshot !== snapshot) return;
    const picker = target.querySelector("select.agent-preview");
    if (!picker || !Array.from(picker.options).some(option => option.value === position.previewAgent)) return;
    picker.value = position.previewAgent;
    picker.onchange();
  }

  function agentCommands(panel, model) {
    const prefix = (windows ? "npx.cmd" : "npx") + " -y @sandbaseai/cli@latest llm ";
    const setup = prefix + "--model " + model;
    const code = element("code", setup);
    const copy = copyButton(t("Copy agent setup", "复制 Agent 配置命令"), code, model);
    const label = element("label", t("Preview a client or configure interactively", "预览客户端配置或交互式接入"));
    const picker = element("select", "");
    picker.autocomplete = "off";
    picker.className = "agent-preview";
    const choices = agentChoices(model);
    for (const [name, id] of [[t("Interactive setup", "交互式接入"), ""], ...choices]) {
      const option = element("option", name);
      option.value = id;
      picker.append(option);
    }
    const instructions = t("Set SANDBASE_API_KEY in your terminal, then run this command to choose an agent.",
      "在终端设置 SANDBASE_API_KEY，再运行命令选择客户端。");
    const hint = element("span", instructions);
    hint.ariaLive = "polite";
    picker.onchange = () => {
      const agent = choices.find(([, id]) => id === picker.value);
      copyRevision++;
      copy.resetFeedback(agent ? t("Copy preview command", "复制预览命令") : t("Copy agent setup", "复制 Agent 配置命令"));
      code.textContent = agent ? prefix + agent[1] + " --model " + model + " --dry-run" : setup;
      hint.textContent = agent ? t("Preview without a key. No configuration changes or model calls.",
        "免密钥预览，不修改配置，也不调用模型。") : instructions;
    };
    label.append(picker, hint);
    panel.append(label, code, copy);
  }

  function resultRow(item) {
    const upcoming = isUpcoming(item);
    const row = element("li", "");
    const price = item.price || {};
    const tokens = tokenRates(item);
    let label = item.type + " · " + item.vendor;
    let reference;
    if (Number.isFinite(price.usd_per_call)) label += " · $" + price.usd_per_call + t(" per call", " / 次");
    if (Number.isFinite(tokens?.input) && Number.isFinite(tokens?.output)) {
      label += t(" · USD per million tokens, input / output ", " · 每百万 token 美元价，输入 / 输出 ") + tokens.input + " / " + tokens.output;
    }
    if (Number.isFinite(tokens?.input) !== Number.isFinite(tokens?.output)) {
      label += Number.isFinite(tokens?.input)
        ? t(" · USD per million input tokens ", " · 每百万输入 token 美元价 ") + tokens.input
        : t(" · USD per million output tokens ", " · 每百万输出 token 美元价 ") + tokens.output;
    }
    if (Number.isFinite(price.usd_from) && Number.isFinite(price.usd_to)) {
      const range = price.usd_from === price.usd_to ? "$" + price.usd_from :
        "$" + price.usd_from + "–$" + price.usd_to;
      label += t(" · Example pricing: ", " · 示例价格 ") + range;
    } else if (Number.isFinite(price.usd_reference)) {
      const method = price.model === "formula" ? t("Formula pricing", "按公式计费")
        : price.model === "usage_based" ? t("Usage-based pricing", "按用量计费") : "";
      if (method) {
        reference = element("div", "");
        reference.className = "reference-price";
        reference.append(element("span", method),
          element("strong", t("Estimate $", "参考价 $") + price.usd_reference));
      } else {
        label += t(" · Reference price: $", " · 参考价格 $") + price.usd_reference +
          t(" (actual cost may vary)", "（实际费用可能不同）");
      }
    }
    const id = element("code", item.name);
    const safe = safeId(item.name);
    row.append(id);
    if (safe) row.append(copyButton(t("Copy ID", "复制 ID"), id, item.name));
    if (!upcoming && item.type === "api" && price.free_quota === true) {
      label += t(" · Shared free quota applies. Extra calls may be billed.", " · 适用共享免费额度，超额可能收费。");
    }
    const tiers = textTiers(item);
    if (tiers) label += t(" (base tier)", "（基础档）");
    row.append(element("div", label));
    if (reference) row.append(reference);
    if (upcoming) row.append(element("strong", t("Coming soon · Not callable in this snapshot",
      "即将上线 · 此快照中尚不可调用")));
    if (item.type === "llm") {
      const labels = Object.keys(capabilityLabels).filter(tag => item.tags?.includes(tag))
        .map(tag => capabilityLabels[tag]);
      if (labels.length) row.append(element("div", (upcoming ? t("Planned: ", "计划支持：") : "") + labels.join(" · ")));
    }
    if (tiers) {
      row.append(element("div", t("Uncached text · Input length sets both rates for the whole request.",
        "未缓存文本按输入长度选档，整次请求的输入和输出均按该档计价。")));
      for (const [threshold, incoming, outgoing] of tiers.slice(1)) {
        row.append(element("div", t("From ", "输入达到 ") + threshold.toLocaleString("en-US") +
          t(" input tokens · ", " token 起 · ") + incoming + " / " + outgoing));
      }
    }
    const required = item.required_inputs;
    if (Array.isArray(required) && required.length && required.every(key => typeof key === "string" && key)) {
      row.append(element("div", t("Required inputs: ", "必填参数：") + required.join(", ")));
      if (required.includes("cookie")) {
        row.append(element("div", t("This API requires a private session cookie. Keep it out of searches, chats, command history and issues. Inspect the schema without sharing it.",
          "此接口需要私密的会话 Cookie。查看参数结构无需提供 Cookie，请勿将它粘贴到搜索框、聊天、命令历史或公开问题中。")));
      }
    }
    if (Array.isArray(item.input_rules)) {
      for (const rule of item.input_rules) {
        const text = zh ? rule?.zh || rule?.en : rule?.en;
        if (typeof text === "string" && text) row.append(element("div", text));
      }
    }
    if (!usingLocalFile() && !upcoming && item.type === "embedding" && required?.includes("input")) {
      row.append(element("div", t("POST /v1/embeddings · Use the ID as model and supply text in input. Read the first vector at data[0].embedding.",
        "POST /v1/embeddings · model 填模型 ID，input 填文本。第一条向量在 data[0].embedding。")));
    }
    if (!usingLocalFile() && imageLookups.has(item.name)) {
      const wholesale = t("For external images, convert for the chosen 1688 search first. Pass the returned URL or reference in imgUrl.",
        "外部图片需先按所选 1688 搜索类型转换，再将返回的网址或引用填入 imgUrl。");
      const hints = {
        "1688/search/by-image": wholesale,
        "1688/search/cross-border-by-image": wholesale,
        "channel3-catalog/products-search-by-image": t("Supply either a public image_url or base64_image.",
          "用 image_url 传公开图片网址，或用 base64_image 传图片内容，二选一。"),
        "google/reverse-image": t("Set image_url to a public image URL.", "image_url 填公开的图片直链。"),
        "pinterest/image-search": t("Use a direct image_url without redirects or hotlink protection.",
          "image_url 填图片直链。重定向或防盗链可能导致结果为空。"),
        "yandex/reverse-image": t("Set url to a public JPG, PNG or WebP image URL.",
          "url 填公开的 JPG、PNG 或 WebP 图片直链。"),
        "alibaba-com/image-search": t("Send exactly one field. Use image_url for a public JPG or PNG up to 5 MB, or url for an Alibaba.com product link.",
          "两个参数只能选一个。image_url 填公开的 JPG 或 PNG 图片网址（最大 5 MB），url 填 Alibaba.com 商品链接。"),
        "channel3/image-search": t("Use a public product image URL in image_url on every page, including requests with page_token.",
          "image_url 填公开的商品图片网址。用 page_token 翻页时也要传入。"),
        "bing/reverse-image": t("Use a public image URL in image_url. Width and height must each be at most 4,000 pixels.",
          "image_url 填公开的图片网址，图片宽和高均不得超过 4,000 像素。"),
        "google/lens": t("Set url to a public image URL, not the page containing it.",
          "url 填公开的图片直链，请勿填写图片所在的网页地址。")
      };
      row.append(element("div", hints[item.name]));
    }
    const validRecord = /^catalog\/models\/[A-Za-z0-9._~/-]+\.json$/.test(item.record) && !item.record.includes("..");
    // Local IDs and record paths must not become outbound or same-site URLs.
    if (usingLocalFile()) {
      if (validRecord) {
        const path = element("code", item.record);
        row.append(element("div", t("Local schema and pricing path", "本地参数与价格文件路径")),
          path, copyButton(t("Copy path", "复制路径"), path, item.name));
      }
      if (safe) row.append(commands(item, false));
      return row;
    }
    if (validRecord) {
      if (safe) {
        const example = item.record.replace(/^catalog\//, "docs/").replace(/\.json$/, upcoming ? ".md" : ".md#call-it");
        const guide = element("a", upcoming ? t("Availability", "上线状态") : t("Code examples", "调用示例"), repo + example);
        guide.className = "result-guide";
        row.append(guide);
        if (!upcoming && !usingLocalFile()) {
          row.append(element("a", t("Check example offline", "离线检查示例"), exampleLink(item)));
        }
      }
      row.append(element("a", t("Schema and pricing", "参数与价格"), repo + item.record));
    }
    if (safe) {
      const usage = item.type === "llm" && tokens && !upcoming && requestCounts ? "&" + requestCounts : "";
      row.append(element("a", t("Inspect with CLI", "用 CLI 查价"), "../?model=" + encodeURIComponent(item.name) + usage + (exampleChoices ? "&" + exampleChoices : "") + "#inspect"));
      if (item.name === "exa/search" && item.type === "api" && !upcoming) {
        row.append(element("a", t("Preview input JSON", "预览输入 JSON"),
          "../?model=exa%2Fsearch" + (exampleChoices ? "&" + exampleChoices : "") + "#preview"));
      }
      if (item.type === "api") {
        row.append(element("a", t("Check free quota", "查询免费额度"), "../api-quota/?model=" + encodeURIComponent(item.name) + (exampleChoices ? "&" + exampleChoices : "")));
      }
      const preview = /^deepseek\/deepseek-v4\.1-(flash(?:-1214)?):free$/.exec(item.name);
      if (preview && item.type === "llm" && !upcoming) {
        row.append(element("a", t("Preview offline", "离线预览请求"), freeGuide + "#" + preview[1]));
      }
      const agentSetup = !upcoming && item.type === "llm" && supportsAgentSetup(item.name);
      const panel = commands(item, validRecord, agentSetup);
      if (agentSetup) agentCommands(panel, item.name);
      if (!upcoming && item.type === "llm" && tokens) {
        const stamp = index?.generated_at;
        const fragment = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(stamp)
          ? "#catalog=" + stamp : "";
        row.append(element("a", t("Estimate text cost", "估算文本费用"),
          "../text-cost/?model=" + encodeURIComponent(item.name) + "&" + (requestCounts || "input=1000&output=200") + (exampleChoices ? "&" + exampleChoices : "") + fragment));
      }
      if (validRecord) {
        const help = element("p", "");
        help.append(feedbackLink(item.name, index?.generated_at || get("samples")?.dataset?.generatedAt),
          t(" · Public issue. Omit credentials and full headers.", " · 反馈内容公开，请勿填写密钥或完整请求头。"));
        if (item.name.endsWith(":free") && !upcoming) {
          const troubleshooting = "../free-models/?model=" + encodeURIComponent(item.name)
            + (exampleChoices ? "&" + exampleChoices : "") + "#http-402";
          const issue = new URL("https://github.com/sandbaseai/sandbase/issues/new");
          issue.searchParams.set("template", "free-model.yml");
          issue.searchParams.set("model", item.name);
          const report = element("a", t("Report another free model failure", "反馈其他免费模型故障"), issue.href);
          report.setAttribute("rel", "noreferrer");
          help.append(element("br", ""),
            element("a", t("Troubleshoot HTTP 402", "排查 HTTP 402"), troubleshooting),
            " · ", report);
        }
        panel.append(help);
      }
      row.append(panel);
      for (const action of row.querySelectorAll?.("a[href]") ?? row.children) {
        if (action.href) action.ariaLabel = action.textContent + " · " + item.name;
      }
    }
    return row;
  }

  const recover = get("recover");
  let resultNotice = "";
  let emptyNotice = "";
  function resetRecovery() {
    if (recover) recover.hidden = true;
    get("platform-choices")?.replaceChildren();
  }
  function offerRecovery(message, label, change) {
    emptyNotice = message;
    if (!recover || !change) return;
    recover.textContent = label;
    recover.hidden = false;
    recover.onclick = event => {
      change();
      detachFilters();
      updateShare();
      return submit(event);
    };
  }

  function renderUntil(limit, retained) {
    const list = get("results");
    const focused = retained && document.activeElement;
    for (const item of matches.slice(shown, limit)) {
      const node = retained?.get(item.name) || resultRow(item);
      const current = list.children[shown];
      if (!current) list.append(node);
      else if (current !== node) list.insertBefore(node, current);
      shown++;
    }
    if (retained) {
      while (list.children.length > shown) list.lastElementChild.remove();
      if (focused?.isConnected && document.activeElement !== focused) focused.focus({ preventScroll: true });
    }
    get("more").hidden = shown >= matches.length;
    const request = get("request-model");
    if (request) request.hidden = Boolean(matches.length || index.scope || usingLocalFile() || emptyNotice ||
      get("type").value || get("price-sort")?.value || wantsFree() || !get("query").value.trim());
    const missing = get("missing-inspect");
    if (missing) {
      missing.replaceChildren();
      const id = get("query").value.trim();
      if (request && !request.hidden && safeId(id) && !/^(?:sk-|sb_|[a-z]:\/)/i.test(id)) {
        const hint = element("p", t(
          "This ID may be newer than the snapshot. After signing in, check live inputs and pricing without starting a run.",
          "此 ID 可能尚未收录。登录后可用以下命令查询实时参数和价格，不会执行任务。"));
        hint.append(runnerChoice(id));
        const code = element("code", inspectPrefix + id + clientFlag);
        code.className = "inspect-command";
        missing.append(hint, code, copyButton(t("Copy CLI command", "复制 CLI 命令"), code, id));
      }
    }
    const filters = activeFilters().map(({ label }) => label);
    get("notice").textContent = matches.length
      ? [...filters, t("Showing ", "已显示 ") + shown + " / " + matches.length].join(" · ")
      : emptyNotice || t("No matches. Try fewer words or clear the filters.", "没有匹配项。请减少关键词或清除筛选。");
    if (index.scope === "summary") {
      if (!matches.length && !emptyNotice) get("notice").textContent = t("No matches in names or tags.", "名称和标签中暂无匹配。");
      get("notice").textContent += pending
        ? t(" · Searching names and tags while descriptions load", " · 已搜索名称和标签，正在加载描述")
        : t(" · Descriptions unavailable. Search covers names and tags.", " · 描述未加载，仅搜索名称和标签。");
    }
    get("notice").textContent += priceNotice;
    get("refresh").textContent = index.scope === "summary"
      ? t("Retry descriptions", "重新加载描述") : t("Refresh", "刷新");
    get("refresh").hidden = index.scope === "summary" ? Boolean(pending) : !(cached || (backup && index.scope !== "free"));
    if (cached) get("notice").textContent += t(" · Browser cache", " · 浏览器缓存");
    const sourceLabel = usingLocalFile() ? t("Local file", "本地文件")
      : backup ? t("Site snapshot", "站点快照") : t("Upstream index", "上游索引");
    const stamp = index.generated_at.replace(/^(\d{4}-\d\d-\d\d)T(\d\d:\d\d):\d\d(?:\.\d+)?Z$/, "$1 $2 UTC");
    get("notice").textContent += " · " + sourceLabel + " " + stamp;
    resultNotice = get("notice").textContent;
  }

  // Parse only the documented search form. Never interpret shell expressions.
  const searchPrefix = /^(?:sandbase(?:\.cmd)?|npx(?:\.cmd)? (?:--registry=https:\/\/registry\.npmjs\.org )?-y @sandbaseai\/cli@latest)[ \t]+(?:search|discover)(?:[ \t]+|$)/;
  function joinCommandLines(value) {
    if (!/^(?:sandbase|npx|python3|py)\b/.test(value)) return value;
    return value.replace(/[ \t][\\`^]\r?\n[ \t]*/g, " ");
  }
  function pastedSearch(value) {
    const command = value.replace(searchPrefix, "");
    // Consume one complete argument at a time. A second occurrence is ambiguous.
    const arg = /(?:(?:-t[ \t]*|--type(?:[ \t]+|=))(api|llm|embedding|image|audio|video|multimodal)|--vendor(?:[ \t]+|=)([a-zA-Z0-9][a-zA-Z0-9._-]*)|(?:-l[ \t]*|--limit(?:[ \t]+|=))([1-9][0-9]?|100)|(-j|--json)|--client(?:[ \t]+|=)([a-z0-9][a-z0-9-]{0,47})|(?:(?:-q[ \t]*|--query(?:[ \t]+|=)))?(?:"([^"\r\n]+)"|'([^'\r\n]+)'|([^\s"';&|<>]+)))(?:[ \t]+|$)/y;
    const keys = ["type", "vendor", "limit", "json", "client", "query", "query", "query"];
    const options = new Map();
    while (arg.lastIndex < command.length) {
      const match = arg.exec(command);
      if (!match) return null;
      const index = match.slice(1).findIndex(part => part !== undefined);
      const key = keys[index];
      const text = match[index + 1].trim();
      if (!text || (text.startsWith("-") && key !== "json") || text.includes("://") || options.has(key)) return null;
      options.set(key, text);
    }
    const query = options.get("query") || "";
    const vendor = options.get("vendor");
    if (!query && !vendor && !options.has("type")) return null;
    return { query: vendor ? (query + " vendor:" + vendor).trim() : query,
      type: options.get("type"), limit: options.get("limit") || "" };
  }
  let sharedLimit = "";

  const toolName = /^sandbase_[a-z0-9]+(?:_[a-z0-9]+)*$/;

  const offlinePrefix = /^(?:python3|py -3) examples\/python\/import_catalog\.py(?:\s|$)/;

  function offlineKeywords(value) {
    const args = value.replace(offlinePrefix, "");
    const token = /--(free-only|json|type|price-sort|limit|search)(?:[ \t]+|$)/y;
    const argument = /(?:"([^"\r\n]+)"|'([^'\r\n]+)'|([^\s"';&|<>]+))(?:[ \t]+|$)/y;
    const options = new Map();
    while (token.lastIndex < args.length) {
      const key = token.exec(args)?.[1];
      if (!key || options.has(key)) return null;
      if (key === "free-only" || key === "json") {
        options.set(key, "1");
        continue;
      }
      argument.lastIndex = token.lastIndex;
      const match = argument.exec(args);
      const text = match?.slice(1).find(part => part !== undefined)?.trim();
      if (!text || text.startsWith("-") || text.includes("://")) return null;
      token.lastIndex = argument.lastIndex;
      options.set(key, text);
    }
    const query = options.get("search") || "";
    const type = options.get("type"), free = options.get("free-only");
    const sort = options.get("price-sort"), limit = options.get("limit");
    if (!query && !type && !free && !sort) return null;
    if (type && !["api", "llm", "embedding", "image", "audio", "video", "multimodal"].includes(type)) return null;
    if (sort && !["call", "input", "output"].includes(sort)) return null;
    if (limit && !/^(?:[1-9][0-9]?|100)$/.test(limit)) return null;
    return { query, type, free, sort, limit };
  }

  const checkPrefix = /^(python3|py -3) -I examples\/python\/check_example\.py(?: |$)/;
  function exampleCheck(value) {
    const prefix = checkPrefix.exec(value);
    if (!prefix) return;
    const args = /^(\S+)(?: --language (python|js|go))?$/.exec(value.slice(prefix[0].length));
    if (args && (safeId(args[1]) || toolName.test(args[1]))) return { id: args[1], windows: prefix[1] === "py -3", language: args[2] };
  }

  function offlineInspection(value) {
    if (!offlinePrefix.test(value)) return;
    const match = /^--show (\S+)(?: --field ([a-zA-Z0-9_][a-zA-Z0-9_-]*))?(?: --json)?$/.exec(value.replace(offlinePrefix, ""));
    if (match && (safeId(match[1]) || toolName.test(match[1]))) return { id: match[1], query: match[2], launcher: value.startsWith("py -3 ") ? "py -3" : "python3" };
  }

  function inspectionQuery(input) {
    let value = input.trim();
    const recordPath = value.replaceAll("\\", "/").replace(/^\.\//, "");
    if (/^(?:docs\/models\/[^\s?#\\]+\.md|catalog\/models\/[^\s?#\\]+\.json)$/.test(recordPath)) {
      value = "https://github.com/sandbaseai/sandbase/blob/main/" + recordPath;
    }
    if (checkPrefix.test(value)) return exampleCheck(value)?.id || value;
    const link = /^\[(`?)([A-Za-z0-9._:/-]{1,160})\1\]\((?:\.\.\/|docs\/)?models\/([^()\s]+)\.md\)$/.exec(value);
    if (link) {
      const [, , label, path] = link;
      return safeId(label) && path === label.replaceAll(":", "~3A") ? label : value;
    }
    // Match the pricing form for standalone Markdown and quoted references.
    if (['``', '""', "''", "“”", "‘’", "「」"].includes(value[0] + value.at(-1))) {
      const inner = value.slice(1, -1);
      if (safeId(inner) || toolName.test(inner)) return inner;
    }
    if (offlinePrefix.test(value)) return offlineInspection(value)?.id || value;
    const cli = /^(?:sandbase(?:\.cmd)?|npx(?:\.cmd)? (?:--registry=https:\/\/registry\.npmjs\.org )?-y @sandbaseai\/cli@latest)[ \t]+([^\r\n]+)$/.exec(value)?.[1];
    const agent = /^llm[ \t]+--model[ \t]+([^\s]+)$/.exec(cli || "") ||
      /^llm[ \t]+[a-z0-9-]+[ \t]+--model[ \t]+([^\s]+)[ \t]+--dry-run$/.exec(cli || "");
    if (agent) return safeId(agent[1]) ? agent[1] : value;
    const inspect = /^inspect([ \t].+)$/.exec(cli || "");
    // A client selects credentials in the CLI, never a different catalog ID.
    const args = inspect?.[1].replace(/[ \t]--client(?:=|[ \t]+)[a-z0-9][a-z0-9-]{0,47}(?=[ \t]|$)/, "").trimEnd();
    const command = args && /^[ \t]+(?:(?:--json|-j)[ \t]+)?(?:--name(?:[ \t]+|=)|-n[ \t]*)?(["']?)([^\s"']+)\1(?:[ \t]+(?:--json|-j))?$/.exec(args);
    if (command) return safeId(command[2]) || toolName.test(command[2]) ? command[2] : value;
    // Decode the repository's Windows-safe model paths locally, without fetching a URL.
    const store = /^https:\/\/www\.sandbase\.ai\/(model|models|apis)\/([^\s?#\\]+?)\/?(?:#[^\s]*)?$/.exec(value);
    if (store) {
      let id;
      try { id = decodeURIComponent(store[2]); } catch { return value; }
      // Only the confirmed DeepSeek store slugs use -free for the :free ID.
      if (store[1] === "models" && /^deepseek\/deepseek-v4\.1-flash(?:-1214)?-free$/.test(id)) {
        id = id.slice(0, -5) + ":free";
      }
      return safeId(id) ? id : value;
    }
    const doc = /^https:\/\/(?:github\.com\/sandbaseai\/sandbase\/blob\/|raw\.githubusercontent\.com\/sandbaseai\/sandbase\/(?:refs\/heads\/)?)(?:main|[0-9a-fA-F]{40})\/(?:docs\/models\/([^\s?#\\]+)\.md|catalog\/models\/([^\s?#\\]+)\.json)(?:\?plain=1)?(?:#[^\s]*)?$/.exec(value);
    if (doc) {
      try {
        const id = decodeURIComponent(doc[1] ?? doc[2]).replace(/~([\dA-F]{2})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
        return safeId(id) ? id : value;
      } catch { return value; }
    }
    if (!/^https:\/\/sandbaseai\.github\.io\/cli\/(?:zh\/)?(?:(?:api-quota|text-cost|sdk-offline|free-models)\/)?\?[^\s\\]+$/.test(value)) return value;
    const { pathname, hash, searchParams: params } = new URL(value);
    const allowed = ["model", "shell", "python", "client", "lang"];
    if (pathname.endsWith("/text-cost/")) {
      // Look up the model only. A comparison may also carry a selected model.
      const fragment = new URLSearchParams(hash.slice(1));
      if ([...fragment.keys()].some(key => !["filter", "catalog"].includes(key) || fragment.getAll(key).length !== 1)) return value;
      allowed.push("input", "output");
    } else if (pathname.endsWith("/sdk-offline/")) {
      if (hash && hash !== "#examples") return value;
    } else if (pathname.endsWith("/free-models/")) {
      if (!params.get("model")?.endsWith(":free") ||
          !["", "#http-401", "#http-402", "#http-429", "#http-503", "#trace-reader", "#reply"].includes(hash)) return value;
    } else if (pathname.endsWith("/api-quota/")) {
      if (!["", "#main", "#inspect", "#eligibility", "#remaining", "#exhausted", "#http-503", "#trace-reader", "#examples", "#chat"].includes(hash)) return value;
    } else if (hash === "#preview") {
      if (params.get("model") !== "exa/search") return value;
    } else if (hash === "#inspect" && (params.has("input") || params.has("output"))) {
      for (const key of ["input", "output"]) {
        const count = params.get(key);
        if (!/^[0-9]{1,9}$/.test(count) || Number(count) > 100000000 || (key === "input" && !Number(count))) return value;
        allowed.push(key);
      }
    } else if (hash && hash !== "#inspect") return value;
    for (const [key, item] of params) {
      if (!allowed.includes(key) || params.getAll(key).length !== 1 ||
          (key === "lang" && !["python", "js", "go"].includes(item)) ||
          (key === "shell" && item !== "cmd") || (key === "python" && item !== "py") ||
          (key === "client" && !/^[\w-]+$/.test(item))) return value;
    }
    const id = params.get("model");
    return id && safeId(id) ? id : value;
  }

  // Keep query interpretation and ranking aligned with import_catalog.py.
  const apiTasks = {
    "搜索": ["search"],
    "评论": ["comment"],
    "视频评论": ["video comment", "video sub comment"],
    "评论回复": ["comment replies", "comment reply", "sub comment"],
    "评论热词": ["comment keywords", "comment tokens", "comment word list", "comment word cloud"],
    "用户资料": ["user profile", "user info"],
    "用户信息": ["user profile", "user info"],
    "笔记搜索": ["search note", "note search"],
    "搜索笔记": ["search note", "note search"],
    "笔记评论": ["note comment"],
    "笔记详情": ["note detail", "note id detail"],
    "视频详情": ["one video", "video detail", "video info", "single video"],
    "热搜": ["hot search", "trending"],
    "粉丝": ["follower", "fans"],
    "用户作品": ["user post", "user videos"]
  };
  const quotaTerms = ["免费api", "免费接口", "免费额度", "免费配额", "免费额度api", "免费配额api", "免费api额度", "免费api配额"];
  const platforms = {
    "今日头条": "toutiao", "头条": "toutiao", "皮皮虾": "pipixia", "西瓜视频": "xigua",
    "苹果商店": "app store", "苹果应用商店": "app store", "谷歌应用商店": "google play",
    "谷歌商店": "google play", "必应地图": "bing maps",
    小红书: "xiaohongshu", 抖音: "douyin", 微博: "weibo", 知乎: "zhihu", 快手: "kuaishou",
    哔哩哔哩: "bilibili", b站: "bilibili", 油管: "youtube", 推特: "twitter"
  };
  const platformAliases = { ...platforms, "谷歌": "google", "必应": "bing", "亚马逊": "amazon", "谷歌地图": "google maps" };
  function addPlatformChoice(name, label) {
    const button = element("button", label);
    button.type = "button";
    button.onclick = event => {
      const query = get("query");
      query.value = query.value.trim().replace(/^platform:"[^"]+"/i, () => 'platform:"' + name + '"');
      detachFilters();
      updateShare();
      return submit(event);
    };
    get("platform-choices").append(button);
  }

  function platformMatches(name, names = new Set(index.models.map(row => row.vendor))) {
    if (names.has(name)) return [name];
    const compact = name.trim().replace(/\s+/g, " ");
    if (names.has(compact)) return [compact];
    const key = compact.toLowerCase();
    const target = Object.hasOwn(platformAliases, key) ? platformAliases[key] : key;
    return [...names].filter(label => label?.toLowerCase() === target).sort();
  }

  // Only a whole platform name or an empty API search can be redirected
  // without losing task terms. Leave ambiguous names and partial IDs alone.
  function quotaScope(input) {
    const text = input.trim();
    if (!text) return "";
    const name = /^platform:"([^"]+)"$/i.exec(text)?.[1] || text;
    const vendors = platformMatches(name);
    if (vendors.length === 1 && !vendors[0].includes('"') &&
        index.models.some(item => item.vendor === vendors[0] && item.type === "api")) return vendors[0];
    return null;
  }

  function searchText(value) {
    // Match the offline catalog without rewriting URLs, commands or exact platform filters.
    if (value.includes("://") || /^(?:platform:"|sandbase |npx |python3 |py -3 )/i.test(value)) return value;
    const text = value.replace(/[Ａ-Ｚａ-ｚ０-９／：．＿－]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
      .replaceAll("\u200b", "").replace(/[Bb]\s+站/g, "b站").trim();
    // Only strip prose around one complete ID or MCP name. Keep dots in IDs.
    let candidate = text.replace(/^(?:模型 *ID|model +ID|API +ID) *: */i, "")
      .replace(/[。，、,；;！!？?]+$/, "").trim();
    if (candidate.startsWith("**") && candidate.endsWith("**")) candidate = candidate.slice(2, -2).trim();
    if (['``', '""', "''", "“”", "‘’", "「」"].includes(candidate[0] + candidate.at(-1))) {
      candidate = candidate.slice(1, -1).trim();
    }
    return safeId(candidate) || toolName.test(candidate) ? candidate : text;
  }

  function parseQuery(input) {
    // Platform pages group by exact display name, including case and spaces.
    const text = searchText(inspectionQuery(input).trim());
    const platform = /^platform:"([^"]+)"(?:\s+|$)/i.exec(text);
    // A bare Chinese platform name selects that platform. Keep multi-word tasks intact.
    const alias = Object.hasOwn(platformAliases, text.toLowerCase());
    let tokens = alias ? [] : text.slice(platform?.[0].length || 0).toLowerCase().split(/\s+/).filter(Boolean);
    // Match the Exa page title and Chinese task names without touching IDs or free-quota phrases.
    const task = tokens.slice(0, tokens.at(-1)?.startsWith("vendor:") ? -1 : undefined);
    const phraseKey = task.join(" ");
    const dataTask = phraseKey.replace(/ *(?:apis?|接口)$/, "");
    if (/^exa *(?:search *(?:apis?|接口)|(?:网页|网络|联网)?搜索 *(?:apis?|接口)?)$/.test(phraseKey)) {
      tokens.splice(0, task.length, "exa/search");
    } else if (/^(?:web search(?: apis?)?|(?:网页|网络|联网)搜索 *(?:apis?|接口))$/.test(phraseKey)) {
      tokens.splice(0, task.length, "网页搜索");
    } else if (Object.hasOwn(dataQueries, dataTask)) {
      tokens.splice(0, task.length, dataTask);
    }
    const amazon = /^(?:亚马逊|amazon)(商品搜索|商品详情|商品评论|商品评价|评论|评价)$/.exec(tokens.join(""));
    if (amazon) tokens.splice(0, tokens.length, amazon[1].startsWith("商品") ? amazon[1] : "商品" + amazon[1], "vendor:amazon");
    // Scope free DeepSeek requests to its namespace, even without Chinese word breaks.
    const deepseek = tokens.join(" ").replace("深度求索", "deepseek");
    const version = /^(?:免费版? *|free )deepseek *(v\d+(?:\.\d+)?(?: flash)?)$/.exec(deepseek);
    if (version || /^(?:(?:免费版? *|free )deepseek(?: *模型| models?)?|deepseek(?: *免费(?:版|模型)?| free(?: models?)?|:free))$/.test(deepseek)) {
      tokens = ["免费大模型", ...(version ? version[1].split(" ") : []), "vendor:deepseek"];
    }
    const vendorSlug = /^vendor:([a-z0-9][a-z0-9._-]*)$/.exec(tokens.at(-1))?.[1];
    if (vendorSlug) tokens.pop();
    // Match generated GitHub headings before interpreting words such as "free" as filters.
    const heading = /^(?:# )?(.+ api(?: \([a-z0-9._:\/-]+\))?: (?:availability|pricing, parameters and code examples))$/.exec(tokens.join(" "))?.[1];
    if (heading) tokens.length = 0;
    // Keep the task when "search" separates the allowance and API nouns.
    const phrase = tokens.join(" ");
    const allowance = /^free (data|search|web search) apis?$/.exec(phrase) ||
      /^免费 *(数据|搜索|网页搜索) *(?:apis?|接口)$/.exec(phrase);
    if (allowance) {
      const task = { 数据: "data", 搜索: "search", 网页搜索: "web search" }[allowance[1]] || allowance[1];
      tokens.splice(0, tokens.length, "free", "api", ...(task === "data" ? [] : task.split(" ")));
    }
    let quotaApi = false;
    // Normalize whole allowance phrases without consuming vendor or task terms.
    const normalized = phrase.replace(/(^| )(?:free (?:apis? (?:quota|allowance)|(?:quota|allowance)(?: apis?)?)|免费 *(?:(?:apis?|接口) *(?:额度|配额)|(?:额度|配额)(?: *(?:apis?|接口))?))(?= |$)/, "$1免费额度");
    if (normalized !== phrase) tokens = normalized.split(" ");
    if (tokens.length === 1 && tokens[0].includes("免费")) {
      for (const task of Object.keys(apiTasks)) {
        const prefix = tokens[0].slice(0, -task.length);
        if (tokens[0].endsWith(task) && quotaTerms.some(term => prefix.endsWith(term))) {
          tokens.splice(0, 1, prefix, task);
          break;
        }
      }
    }
    for (const [i, token] of tokens.entries()) {
      if (quotaTerms.includes(token)) {
        tokens.splice(i, 1);
      } else if (["free", "免费"].includes(token) && ["api", "apis", "接口"].includes(tokens[i + 1])) {
        tokens.splice(i, 2);
      } else {
        if (!token.includes("免费")) continue;
        const platform = Object.keys(platforms).find(key =>
          quotaTerms.some(term => token === key + term || token === term + key));
        if (!platform) continue;
        tokens[i] = platform;
      }
      quotaApi = true;
      break;
    }
    // Match task phrases typed directly or appended to a platform directory link.
    let selectedPlatform = alias ? text : platform?.[1];
    // Match import_catalog.py without conflating video URLs with audio uploads.
    const videoPhrase = phrase.replace(/^(?:提取 *|extract )/, "").replace(/ *(?:apis?|接口)$/, "")
      .replace(/^transcribe (?:a |an )?([^ ]+ )?videos?$/, "$1video transcript");
    const videoPlatform = /^(抖音|douyin|快手|kuaishou|小红书|xiaohongshu|哔哩哔哩|b站|bilibili|油管|youtube|tiktok|vimeo) */.exec(videoPhrase);
    let videoAction = videoPhrase.slice(videoPlatform?.[0].length || 0);
    if (phrase.startsWith("提取") && /^(?:视频)?文案$/.test(videoAction)) videoAction = "文案提取";
    // Bare English tags can also identify video editing models.
    const videoTask = (selectedPlatform || vendorSlug || !/^(?:subtitles?|captions?)$/.test(phrase)) &&
      (!videoPlatform || !(selectedPlatform || vendorSlug)) &&
      /^(?:视频转文字|视频转写|视频转录|(?:视频)?(?:提取字幕|字幕提取|字幕)|(?:视频)?(?:提取文案|文案提取)|video to text|(?:extract )?(?:video )?(?:subtitles?|captions?)|video transcripts?)$/.test(videoAction);
    if (videoTask) {
      const prefix = videoPlatform?.[1];
      if (prefix) selectedPlatform = platforms[prefix] || prefix;
      tokens.length = 0;
    }
    if (!quotaApi && !selectedPlatform && !vendorSlug) {
      const compact = tokens.join("");
      for (const [key, vendor] of Object.entries(platforms)) {
        const prefix = [key, vendor].find(part =>
          compact.startsWith(part) && Object.hasOwn(apiTasks, compact.slice(part.length)));
        if (!prefix) continue;
        selectedPlatform = vendor;
        tokens.splice(0, tokens.length, compact.slice(prefix.length));
        break;
      }
    }
    // Match endpoint names, not incidental mentions of comments in descriptions.
    if ((quotaApi || selectedPlatform || vendorSlug) && ["comment", "comments"].includes(tokens.at(-1))) {
      tokens[tokens.length - 1] = "评论";
    }
    // Split only a known family followed by a complete task. Leave literal IDs alone.
    for (let i = 0; i < tokens.length; i++) {
      const family = Object.keys(families).find(key => tokens[i].startsWith(key) &&
        Object.hasOwn(aliases, tokens[i].slice(key.length)));
      if (family) tokens.splice(i, 1, family, tokens[i].slice(family.length));
    }
    let keywords = [];
    const tasks = [];
    // Match complete phrases only. A literal ID or a bare "free" stays searchable.
    const freeTypes = [];
    tokens = tokens.join(" ").replace(
      /(^| )(?:free (?:ai )?(?:(text|chat|language|image|video|audio|embedding) )?models?|免费 *ai *模型)(?= |$)/g,
      (_, space, kind) => {
        if (kind) freeTypes.push(["text", "chat", "language"].includes(kind) ? "llm" : kind);
        return space + ":free";
      }
    ).split(" ").filter(Boolean);
    let freeLlm = false;
    let free = tokens.some(token => token.endsWith(":free"));
    for (let i = 0; i < tokens.length; i++) {
      const token = Object.hasOwn(platforms, tokens[i]) ? platforms[tokens[i]] : tokens[i];
      if ((quotaApi || selectedPlatform || vendorSlug) && Object.hasOwn(apiTasks, token)) {
        tasks.push(token);
        continue;
      }
      const prefix = token === "free" || token === "免费";
      if (["免费大模型", "免费语言模型", "免费llm", "免费llms"].includes(token)) {
        free = freeLlm = true;
      } else if (prefix && ["llm", "llms", "大模型", "语言模型"].includes(tokens[i + 1])) {
        free = freeLlm = true;
        i++;
      } else if (prefix && ["chat", "language"].includes(tokens[i + 1]) && ["model", "models"].includes(tokens[i + 2])) {
        free = freeLlm = true;
        i += 2;
      } else if (token.startsWith("免费") && Object.hasOwn(aliases, token.slice(2))) {
        free = true;
        keywords.push(token.slice(2));
      } else if (["免费模型", "免费", ":free"].includes(token)) {
        free = true;
        if (token === "免费" && tokens[i + 1] === "模型") i++;
      } else if (token === "free" && ["model", "models", "chat"].includes(tokens[i + 1])) {
        free = true;
        if (tokens[i + 1] !== "chat") i++;
      } else {
        keywords.push(token);
      }
    }
    // "Hunyuan 3D modeling" shares one 3D token between the family and task.
    const hunyuan = /^(?:腾讯混元|混元|hunyuan)(?:3d)?(3d建模|3dmodell?ing|图生3d|图片转3d|文生3d|image-to-3d|text-to-3d|imageto3d|textto3d)$/.exec(keywords.join(""));
    if (hunyuan) {
      keywords = ["hunyuan3d", "3d-modeling"];
      if (/^(图生|图片转|image)/.test(hunyuan[1])) keywords.push("image-to-3d");
      if (/^(文生|text)/.test(hunyuan[1])) keywords.push("text-to-3d");
    }
    // Join only known tasks. Keep vendor terms and literal IDs separate.
    let words = [];
    for (let i = 0; i < keywords.length;) {
      let word = keywords[i], consumed = 1;
      for (const size of [4, 3, 2]) {
        if (i + size > keywords.length) continue;
        const parts = keywords.slice(i, i + size);
        if (Object.hasOwn(aliases, parts.join(" "))) word = parts.join(" ");
        else if (Object.hasOwn(aliases, parts.join(""))) word = parts.join("");
        else if (size === 3 && parts[1] === "to" && taskTags.has(parts.join("-"))) word = parts.join("-");
        else continue;
        consumed = size;
        break;
      }
      words.push(word);
      i += consumed;
    }
    if (words.includes("free") && words.some(word => Object.hasOwn(capabilities, word))) {
      free = true;
      words = words.filter(word => word !== "free");
      keywords = keywords.filter(word => word !== "free");
    }
    const terms = words.map(word => Object.hasOwn(aliases, word) ? aliases[word] : word);
    const types = words.filter(word => Object.hasOwn(taskTypes, word)).map(word => taskTypes[word]);
    for (const term of terms) if (Object.hasOwn(outputTypes, term)) types.push(outputTypes[term]);
    const requiredTags = words.filter(word => Object.hasOwn(capabilities, word)).map(word => capabilities[word]);
    types.push(...freeTypes);
    if (freeLlm || requiredTags.length) types.push("llm");
    if (quotaApi || tasks.length || videoTask) types.push("api");
    return { heading, words, terms, tasks, videoTask, free, platform: selectedPlatform, vendorSlug, types, requiredTags, quotaApi, query: keywords.join(" ") };
  }

  let pendingId;
  function clearPreview() {
    pendingId = null;
    get("preview").hidden = true;
    get("preview").replaceChildren();
    get("samples").hidden = false;
  }

  function matchesType(filter, kind) {
    if (filter === "multimodal") return ["image", "audio", "video"].includes(kind);
    return !filter || filter === kind;
  }

  const shoppingTasks = {
    "product-search": ["/search", "/search-products"],
    "product-details": ["/product", "/product-detail"],
    "product-reviews": ["/reviews", "/product-reviews"]
  };

  function rankModels(models, { heading, words, terms, tasks, videoTask, query, platform, vendorSlug, types, requiredTags, quotaApi }, type, onlyFree, summaryOnly = false) {
    const shopping = terms.filter(term => Object.hasOwn(shoppingTasks, term));
    const prefixes = words.filter(word => Object.hasOwn(families, word)).map(word => families[word]);
    const phrase = terms.join(" ");
    const tag = terms.join("-");
    const dataLabel = Object.values(dataQueries).includes(tag) ? tag.replaceAll("-", " ") : "";
    const primary = [dataLabel, dataLabel + "s", dataLabel + " search", "latest " + dataLabel + "s"];
    const byTool = toolName.test(query);
    const matchExa = words.includes("exa");
    // A platform name like Threads can also appear in another vendor's description.
    const vendorOnly = quotaApi && query && models.some(item =>
      item.type === "api" && item.vendor?.toLowerCase() === query);
    // Compatibility claims in descriptions do not identify the provider.
    if (!vendorSlug && types.includes("embedding") && terms.length === 2) {
      const provider = terms.find(term => term !== "embedding");
      if (provider && models.some(item => item.type === "embedding" && item.name.toLowerCase().startsWith(provider + "/"))) {
        vendorSlug = provider;
      }
    }
    const groups = [[], [], [], []];
    for (const item of models) {
      if (!matchesType(type, item.type) || onlyFree && !item.name.endsWith(":free")) continue;
      if (quotaApi && !quotaEligible(item)) continue;
      if (platform && item.vendor !== platform) continue;
      if (vendorSlug && !item.name.toLowerCase().startsWith(vendorSlug + "/")) continue;
      if (vendorOnly && item.vendor?.toLowerCase() !== query) continue;
      if (types.some(kind => kind !== item.type)) continue;
      if (prefixes.some(prefix => !item.name.toLowerCase().startsWith(prefix))) continue;
      if (requiredTags.length && (isUpcoming(item) || requiredTags.some(tag => !item.tags.includes(tag)))) continue;
      const title = (item.display_name || "").toLowerCase();
      if (heading) {
        const label = title.trim().replace(/\s+/g, " ");
        const suffix = isUpcoming(item) ? ": availability" : ": pricing, parameters and code examples";
        const base = label + (label.endsWith(" api") ? "" : " api");
        if (base + suffix === heading || base + " (" + item.name.toLowerCase() + ")" + suffix === heading) groups[0].push(item);
        continue;
      }
      const name = item.name.toLowerCase();
      if (videoTask && (name.endsWith("-result") ||
          !/video (?:transcript|caption|subtitle)/.test((name.split("/").at(-1) + " " + title).replaceAll("-", " ")))) continue;
      if (tasks.length) {
        // A metric in the description does not establish the purpose of an endpoint.
        const endpoint = name.split("/").at(-1);
        const label = (endpoint + " " + title).replaceAll("-", " ");
        if (!tasks.every(task => apiTasks[task].some(term => label.includes(term)))) continue;
        // Comment analytics and permission checks do not return comment threads.
        if (tasks.includes("评论") || tasks.includes("视频评论")) {
          if (apiTasks["评论热词"].some(term => label.includes(term)) ||
              /(?:^|-)(?:stats|metrics|config|likers|reactions|translate|allow|count|open)(?:-|$)/.test(endpoint)) continue;
        }
      }
      if (byTool) {
        // Compare every ID in the forward direction so collisions remain visible.
        if (mcpName(name) === query) groups[0].push(item);
        continue;
      }
      if (!query || query === name || query === title) {
        groups[0].push(item);
        continue;
      }
      const tags = item.tags.map(value => value.toLowerCase());
      if (terms.includes("multiview-to-3d") && !tags.includes("multiview-to-3d")) continue;
      if (terms.includes("3d-modeling")) {
        if (!tags.some(tag => ["image-to-3d", "text-to-3d", "multiview-to-3d"].includes(tag)) ||
            tags.includes("character-animation") || tags.includes("part-segmentation")) continue;
        tags.push("3d-modeling");
      }
      if (item.type === "embedding") tags.push("embedding");
      if (["image", "video"].includes(item.type) && name.split("/").includes("upscale") && !tags.includes("upscaling")) {
        tags.push("upscaling");
      }
      if (terms.includes("google-maps/reviews") && name !== "google-maps/reviews") continue;
      for (const task of shopping) {
        if (task === "product-reviews" && name === "etsy/reviews") continue; // Storefront feedback
        if ((task === "product-search" && name === "channel3/search") ||
            (tags.includes("ecommerce") && shoppingTasks[task].some(path => name.endsWith(path)))) tags.push(task);
      }
      if (shopping.some(task => !tags.includes(task))) continue;
      if (terms.includes("remove-background") && !tags.includes("remove-background")) {
        if (!name.endsWith("/remove-bg") && !name.endsWith("/remove-background") && !title.includes("remove background")) continue;
        tags.push("remove-background");
      }
      if (name.endsWith("/video-dubbing")) tags.push("dubbing");
      if (name.endsWith("/stem-separation")) tags.push("stem-separation");
      if (item.type === "video" && tags.includes("background-removal")) tags.push("video-background-removal");
      if (tags.includes("segmentation")) tags.push("image-segmentation");
      if (name.endsWith("/outpaint")) tags.push("image-outpaint");
      if (terms.some(term => taggedTasks.has(term) && !tags.includes(term))) continue;
      if (terms.includes("image-source-search")) {
        if (!imageSources.has(name)) continue;
        tags.push("image-source-search");
      }
      if (terms.includes("product-image-search")) {
        if (!productImages.has(name)) continue;
        tags.push("product-image-search");
      }
      if (imageLookups.has(name)) tags.push("reverse-image-search");
      if (terms.includes("reverse-image-search") && !tags.includes("reverse-image-search")) continue;
      const text = [name, title, item.vendor, summaryOnly ? "" : item.description, ...tags].join(" ").toLowerCase();
      // Keep Exa distinct from "exact phrase" and "example".
      if (matchExa && !/(?:^|[^a-z0-9])exa(?![a-z0-9])/.test(text)) continue;
      const all = terms.every((term, i) => Object.hasOwn(mediaCategories, words[i]) || text.includes(words[i]) || text.includes(term) ||
        text.includes(term.replaceAll("-", " ")));
      const direct = terms.some(term => tags.includes(term));
      if (query === item.vendor?.toLowerCase() || query === name.replaceAll("/", " ").replaceAll("-", " ")) groups[0].push(item);
      else if (dataLabel && item.type === "api" && (all || text.includes(query) || text.includes(phrase))) {
        // A provider name or a mention in the description is weaker than an endpoint title.
        const prefix = item.vendor?.toLowerCase() + " ";
        const label = (title.startsWith(prefix) ? title.slice(prefix.length) : title).replaceAll("-", " ");
        const endpoint = name.split("/").at(-1).replaceAll("-", " ");
        // The Census endpoint only accepts US addresses.
        if (dataLabel === "geocode" && name === "geocoding-geo-census/geocode") groups[2].push(item);
        else if (primary.includes(label) || primary.includes(endpoint)) groups[1].push(item);
        else if (label.includes(dataLabel) || endpoint.includes(dataLabel)) groups[2].push(item);
        else groups[3].push(item);
      } else if (tags.includes(tag) || (all && direct)) groups[1].push(item);
      else if (text.includes(query) || text.includes(phrase)) groups[2].push(item);
      else if (all) groups[3].push(item);
    }
    // Prefer a full model slug over aliases that mention it in their description.
    if (query.includes(" ")) {
      const slug = query.replace(/\s+/g, "-") + (onlyFree && !query.endsWith(":free") ? ":free" : "");
      const suffixes = ["/" + slug];
      if (vendorSlug) suffixes.push("/" + vendorSlug + "-" + slug);
      const preferred = [];
      for (let i = 1; i < groups.length; i++) {
        groups[i] = groups[i].filter(item => {
          if (item.type === "api" || !suffixes.some(suffix => item.name.toLowerCase().endsWith(suffix))) return true;
          preferred.push(item);
          return false;
        });
      }
      groups[1].unshift(...preferred);
    }
    return groups;
  }

  const embedded = new Map();
  function embeddedModels(scope = "llm") {
    if (!embedded.has(scope)) {
      try {
        const rows = JSON.parse(get(scope + "-index")?.textContent || "[]");
        const valid = Array.isArray(rows) && rows.every(row => typeof row?.name === "string" &&
          Array.isArray(row.tags) && (scope !== "quota" ? row.type === scope :
            row.type === "api" && row.price?.free_quota === true && typeof row.vendor === "string"));
        embedded.set(scope, valid ? rows : []);
      } catch {
        embedded.set(scope, []);
      }
    }
    return embedded.get(scope);
  }

  // Descriptions cannot affect these exhaustive type, tag or vendor filters.
  function embeddedScope(parsed) {
    if (parsed.free || get("free").checked) return null;
    const type = get("type").value;
    if (["llm", "embedding"].includes(type) && !get("query").value.trim()) return type;
    if (parsed.platform) {
      // Exact quota links need no descriptions. Resolve unknown platforms
      // against the full index so vendors without a quota remain discoverable.
      return parsed.quotaApi && !parsed.query &&
        embeddedModels("quota").some(row => row.vendor === parsed.platform) ? "quota" : null;
    }
    if (parsed.quotaApi) {
      if (!parsed.query || embeddedModels("quota").some(row => row.vendor.toLowerCase() === parsed.query)) return "quota";
      return null;
    }
    return parsed.requiredTags.length && parsed.requiredTags.length === parsed.words.length ? "llm" : null;
  }

  function preview() {
    clearPreview();
    const samples = get("samples");
    const type = get("type").value;
    const parsed = parseQuery(get("query").value);
    const { terms, types, quotaApi } = parsed;
    if (parsed.platform || quotaApi || !terms.length || !samples?.dataset) return;
    const nodes = new Map();
    const id = searchText(inspectionQuery(get("query").value));
    const onlyFree = wantsFree();
    if ((!type || type === "llm") && types.every(kind => kind === "llm")) {
      const groups = rankModels(embeddedModels(), parsed, type, onlyFree);
      for (const item of groups[0].length ? groups[0] : groups.flat()) nodes.set(item.name, item);
    }
    // An exact API can be previewed immediately, but the full index may
    // contain other versions and description matches for the same query.
    if (!onlyFree && (!type || type === "api") && safeId(id)) {
      const exact = embeddedModels("quota").find(row => row.name === id);
      if (exact) nodes.set(id, exact);
    }
    if (onlyFree && !nodes.size) return;
    for (const row of onlyFree || parsed.requiredTags.length || nodes.has(id) ? [] : samples.querySelectorAll("[data-tag]")) {
      if (!matchesType(type, row.dataset.type) || types.some(kind => kind !== row.dataset.type)) continue;
      const name = row.querySelector("code").textContent;
      if (parsed.vendorSlug && !name.toLowerCase().startsWith(parsed.vendorSlug + "/")) continue;
      const text = name.toLowerCase() + " " + row.dataset.tag;
      if (!terms.every(term => text.includes(term)) || nodes.has(name) || !row.dataset.info) continue;
      const { vendor, price, required_inputs } = JSON.parse(decodeURIComponent(row.dataset.info));
      const record = row.querySelector("a").href.slice(repo.length);
      nodes.set(name, { name, type: row.dataset.type, vendor, price, required_inputs, record });
    }
    const examples = comparePrices([...nodes.values()]).slice(0, Math.min(5, Number(sharedLimit || 5)));
    if (!examples.length) {
      // Build read-only commands locally without implying a match or a price.
      const name = searchText(inspectionQuery(get("query").value));
      if (type || get("price-sort")?.value || !safeId(name)) return;
      const title = element("strong", t("Unverified ID · ", "ID 尚未核实 · ") + name);
      const panel = commands({ name }, false);
      pendingId = { name, title };
      get("preview").replaceChildren(title, panel);
      get("preview").hidden = false;
      samples.hidden = true;
      return;
    }
    const title = t("Matching examples only · ", "仅展示匹配示例 · ") + samples.dataset.date;
    const list = element("ul", "");
    list.append(...examples.map(resultRow));
    get("preview").replaceChildren(element("strong", title), list);
    get("preview").hidden = false;
    samples.hidden = true;
  }

  // Offer a correction only for a single insertion, deletion, substitution or swap.
  function nearId(a, b) {
    if (Math.abs(a.length - b.length) > 1 || a === b) return false;
    if (a.length > b.length) return nearId(b, a);
    let i = 0;
    while (i < a.length && a[i] === b[i]) i++;
    if (a.length < b.length) return a.slice(i) === b.slice(i + 1);
    return a.slice(i + 1) === b.slice(i + 1) ||
      (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
  }

  // A weaker fallback for two dropped letters without guessing model version numbers.
  function missingLetters(id, name) {
    if (name.length !== id.length + 2) return false;
    const start = id.lastIndexOf("/") + 1;
    if (id.length - start < 4 || !name.startsWith(id.slice(0, start))) return false;
    let i = start;
    for (let j = start; j < name.length; j++) {
      if (name[j] === id[i]) i++;
      else if (!/[a-z]/.test(name[j])) return false;
    }
    return i === id.length;
  }

  function suggestId({ words, platform, vendorSlug }, type, onlyFree) {
    const id = words[0];
    if (words.length !== 1 || id.length > 160) return;
    const tool = toolName.test(id);
    if (!tool && !id.includes("/")) return;
    const prefix = id.slice(0, id.indexOf("/") + 1);
    // Keep an existing vendor even when its models are hidden by filters.
    if (prefix === "/" || prefix === id) return;
    const knownVendor = !tool && index.models.some(item => item.name.toLowerCase().startsWith(prefix));
    let suggestion, fallback;
    let ambiguous = false;
    for (const item of index.models) {
      if ((!matchesType(type, item.type)) || (onlyFree && !item.name.endsWith(":free"))) continue;
      const name = item.name.toLowerCase();
      if (platform && item.vendor !== platform) continue;
      if (vendorSlug && !name.startsWith(vendorSlug + "/")) continue;
      if (tool) {
        // Preserve the provider and never suggest a paid ID for an explicit free suffix.
        if (!id.startsWith(mcpName(name.split("/")[0]) + "_")) continue;
        if (id.endsWith("_free") && !name.endsWith(":free")) continue;
        if (!nearId(id, mcpName(name))) continue;
      } else {
        if (knownVendor && !name.startsWith(prefix)) continue;
        if (!nearId(id, name)) {
          if (knownVendor && !suggestion && missingLetters(id, name)) {
            if (fallback) ambiguous = true;
            fallback = item;
          }
          continue;
        }
      }
      if (suggestion) return;
      suggestion = item;
    }
    return suggestion || (ambiguous ? undefined : fallback);
  }

  function search(keepPosition = false) {
    // Do not remove a command the visitor is reading or copying.
    const panel = get("preview");
    if (!panel.querySelector?.("details[open]") && !panel.contains?.(document.activeElement)) {
      clearPreview();
    } else if (!panel.querySelector("#dismiss-preview")) {
      // Summary and description results can arrive in separate passes.
      const dismiss = element("button", t("Close preview and view results", "关闭预览，查看结果"));
      dismiss.id = "dismiss-preview";
      dismiss.type = "button";
      dismiss.onclick = () => {
        clearPreview();
        revealStatus();
      };
      panel.append(dismiss);
    }
    const type = get("type").value;
    const parsed = parseQuery(get("query").value);
    const { words, free, types, query, quotaApi } = parsed;
    const onlyFree = free || get("free").checked;
    const names = parsed.platform && new Set(index.models.map(row => row.vendor));
    const choices = parsed.platform ? platformMatches(parsed.platform, names) : [];
    if (choices.length === 1) parsed.platform = choices[0];
    const groups = rankModels(index.models, parsed, type, onlyFree);
    if (pendingId) {
      const { name, title } = pendingId;
      const found = groups[0].some(item => item.name === name);
      title.textContent = (found ? t("ID found in this snapshot · ", "快照中已找到此 ID · ")
        : t("Exact ID missing from this snapshot · ", "此快照中没有该完整 ID · ")) + name;
    }
    const ranked = groups.flat();
    const previous = matches;
    matches = comparePrices(ranked);
    const excluded = ranked.length - matches.length;
    priceNotice = excluded ? t(" · Excluded " + excluded + " unavailable or missing the selected unit price",
      " · 已排除 " + excluded + " 条尚不可调用或缺少所选单价的记录") : "";
    if (["input", "output"].includes(get("price-sort")?.value) && matches.some(textTiers)) {
      priceNotice += t(" · Sorted by base rates. Longer inputs can change both rates.",
        " · 按基础档单价排序，长输入可能改变输入和输出单价。");
    }
    if (matches.some(({ price }) => Number.isFinite(price?.usd_from) && Number.isFinite(price?.usd_to))) {
      priceNotice += t(" · Example prices use sample inputs. Actual charges can exceed the highest example.",
        " · 示例价格按样例参数计算，实际费用可能高于最高示例价。");
    }
    if (!onlyFree && words.includes("free")) priceNotice += t(
      " · Keyword matches may be paid. Search for free LLMs or free API to filter by eligibility.",
      " · 关键词结果可能收费。搜索「免费大模型」或「免费 API」可按资格筛选。");
    if (quotaApi && matches.length) priceNotice += t(
      " · Shared API allowance. Check sandbase balance first. Extra calls may be billed.",
      " · 适用组织共享额度。调用前用 sandbase balance 查剩余次数，超额可能收费。");
    emptyNotice = "";
    resetRecovery();
    // Keep exact platform results separate. Only offer variants with matching rows.
    if (choices.length === 1 && /^platform:"[^"]+"/i.test(get("query").value.trim())) {
      const key = parsed.platform.toLowerCase();
      for (const name of names) {
        if (name === parsed.platform || name?.toLowerCase() !== key || name.includes('"')) continue;
        const related = rankModels(index.models, { ...parsed, platform: name }, type, onlyFree);
        const count = comparePrices(related.flat()).length;
        if (count) addPlatformChoice(name, t("Also listed under ", "查看同名平台 ") + name + " (" + count + ")");
      }
    }
    if (!matches.length) {
      // Prefer the exact ID over a spelling suggestion when only the type is wrong.
      const hiddenId = type && !excluded && query.includes("/") &&
        index.models.find(item => item.name.toLowerCase() === query && !matchesType(type, item.type));
      const target = hiddenId && Array.from(get("type").options || []).find(option => option.value === hiddenId.type);
      const wrongType = target && rankModels([hiddenId], parsed, "", onlyFree)[0].length;
      // Tool names can map to multiple IDs. Retry only without the type constraint.
      const hiddenTools = type && !excluded && toolName.test(query)
        ? rankModels(index.models, parsed, "", onlyFree)[0] : [];
      const suggested = !hiddenTools.length && !wrongType && !quotaApi && !excluded && suggestId(parsed, type, onlyFree);
      const platform = onlyFree && type === "api" && !quotaApi ? quotaScope(get("query").value) : null;
      if (choices.length > 1) {
        offerRecovery(t("Several platform names match. Choose the exact spelling.", "有多个平台名称匹配，请选择准确的名称。"));
        for (const name of choices) addPlatformChoice(name, name);
      } else if (parsed.platform && !choices.length && !onlyFree) {
        offerRecovery(t("Platform not found. Check the name or search without the platform filter.",
          "未找到此平台，请检查名称或移除平台筛选。"), t("Search without platform", "移除平台筛选"), () => {
          const text = get("query").value.trim();
          get("query").value = Object.hasOwn(platformAliases, text.toLowerCase()) ? "" : text.replace(/^platform:"[^"]+"/i, "").trim();
        });
      } else if (quotaApi && (onlyFree || (type && type !== "api"))) {
        const message = onlyFree
          ? t("Data API allowances and :free models are separate.", "数据 API 额度与 :free 模型分开计算。")
          : t("The selected type excludes data APIs.", "当前类型筛选排除了数据 API。");
        offerRecovery(message, free
          ? t("Show all quota-eligible APIs", "查看全部适用额度的 API")
          : t("Search quota-eligible APIs", "在适用额度的 API 中搜索"), () => {
            get("free").checked = false;
            // Keep vendor and task terms unless the query itself requests :free models.
            if (free) get("query").value = t("free API", "免费 API");
            if (type && type !== "api") get("type").value = "api";
            if (get("price-sort").value !== "call") get("price-sort").value = "";
          });
      } else if (platform !== null &&
          index.models.some(quotaEligible)) {
        const scoped = platform && index.models.some(item => item.vendor === platform && quotaEligible(item));
        const message = !platform || scoped
          ? t("Data API allowances and :free models are separate. Extra calls may be billed.",
            "数据 API 共享额度与 :free 模型分开计算，超额可能收费。")
          : t("This catalog lists no quota-eligible APIs for " + platform + ". The :free suffix applies to models.",
            "当前目录中 " + platform + " 没有标记适用共享额度的 API。:free 后缀用于模型。");
        offerRecovery(message, scoped
          ? t("Show quota-eligible APIs for " + platform, "查看 " + platform + " 适用共享额度的 API")
          : t("Show quota-eligible APIs across all platforms", "查看所有平台适用共享额度的 API"), () => {
            get("free").checked = false;
            get("query").value = (scoped ? 'platform:"' + platform + '" ' : "") + t("free API", "免费 API");
            if (get("price-sort").value !== "call") get("price-sort").value = "";
          });
      } else if (hiddenTools.length) {
        const resetPrice = comparePrices(hiddenTools).length !== hiddenTools.length;
        offerRecovery(t("The selected type hides matches for this MCP tool name.",
          "其他类型中找到了这个 MCP 工具名。"),
          resetPrice ? t("Clear type and price sorting", "清除类型和价格排序")
            : t("Search all types", "搜索所有类型"), () => {
              get("type").value = "";
              if (resetPrice) get("price-sort").value = "";
            });
      } else if (wrongType) {
        const resetPrice = !comparePrices([hiddenId]).length;
        const label = target.textContent || target.value;
        offerRecovery(resetPrice
          ? t("This ID has a different type and no price in the selected unit.", "此 ID 属于其他类型，且没有所选单位的价格。")
          : t("This ID exists outside the selected type.", "已找到此 ID，但它不属于当前所选类型。"),
          resetPrice ? t("Clear price sorting and switch to ", "取消价格排序并切换到") + label
            : t("Switch to ", "切换到") + label, () => {
              get("type").value = target.value;
              if (resetPrice) get("price-sort").value = "";
            });
      } else if (suggested) {
        const resetPrice = !comparePrices([suggested]).length;
        const action = resetPrice
          ? t("Clear price sorting and search for ", "取消价格排序并搜索 ")
          : t("Search for ", "搜索 ");
        offerRecovery(resetPrice
          ? t("The suggested ID has no price in the selected unit.", "建议的 ID 没有所选单位的价格。")
          : t("No matching ID. Check the spelling.", "没有匹配的型号，请检查拼写。"),
          action + suggested.name, () => {
            if (resetPrice) get("price-sort").value = "";
            get("query").value = [
              parsed.platform && 'platform:"' + parsed.platform + '"',
              suggested.name,
              parsed.vendorSlug && "vendor:" + parsed.vendorSlug
            ].filter(Boolean).join(" ");
            if (onlyFree) get("free").checked = true;
          });
      } else if (new Set(types).size > 1) {
        offerRecovery(t("These tasks require different types. Search for one task at a time.",
          "这些任务需要不同类型的模型，请分开搜索。"));
      } else if (types.length && !matchesType(type, types[0])) {
        const label = Array.from(get("type").options || []).find(option => option.value === types[0])?.textContent;
        offerRecovery(t("The selected type conflicts with this task.", "当前类型与搜索任务冲突。"),
          t("Search within ", "改为搜索") + (label || types[0]),
          () => { get("type").value = types[0]; });
      } else if (excluded && ranked.every(isUpcoming)) {
        offerRecovery(t("These matches are not available yet and cannot be compared by price.",
          "匹配项尚未上线，暂时无法比较价格。"),
          t("View availability", "查看上线状态"), () => { get("price-sort").value = ""; });
      } else if (excluded && ranked.every(row => row.type === "embedding" && Number.isFinite(tokenRates(row)?.input))) {
        offerRecovery(t("These embedding models are billed by input tokens.", "这些向量模型按输入 token 计费。"),
          t("Compare input prices", "比较输入价格"), () => { get("price-sort").value = "input"; });
      } else if (excluded) {
        offerRecovery(t("No matches have the selected price unit.", "匹配结果都没有所选单位的价格。"),
          t("Show all matches by relevance", "按相关性显示全部匹配项"),
          () => { get("price-sort").value = ""; });
      } else if (onlyFree && (query || type || get("price-sort")?.value) &&
          index.models.some(item => item.name.endsWith(":free"))) {
        const quota = type === "api" ? t(
          " The :free suffix does not indicate data API quota eligibility. After signing in, check free_api_quota.remaining with sandbase balance --json.",
          " 数据 API 的免费额度与 :free 后缀无关。登录后运行 sandbase balance --json，查看 free_api_quota.remaining 了解剩余次数。"
        ) : "";
        offerRecovery(t("No :free IDs match these filters.", "当前筛选条件下没有匹配的 :free 型号。") + quota,
          t("Show all :free IDs", "查看所有 :free 型号"), () => {
            get("free").checked = true;
            get("query").value = get("type").value = get("price-sort").value = "";
          });
      }
    } else if (excluded) {
      offerRecovery("", t("Show all " + ranked.length + " matches by relevance",
        "按相关性查看全部 " + ranked.length + " 条匹配结果"), () => { get("price-sort").value = ""; });
    }
    // Descriptions can finish after the reader has expanded several pages.
    // Only reuse rows from the same snapshot.
    const pageSize = Number(sharedLimit || 15);
    let limit = keepPosition && shown ? Math.max(pageSize, shown) : pageSize;
    const unchanged = keepPosition && shown && matches.length >= shown &&
      previous.slice(0, shown).every((item, i) => item.name === matches[i].name);
    const loadingDescriptions = index.scope === "summary" && pending;
    let position = returnPosition;
    if (!unchanged && keepPosition && shown && !position) {
      // Descriptions can move the item being read beyond the last expanded page.
      // Anchor the visible row in memory, including after the user scrolls on Back.
      const rows = get("results").children;
      for (let i = 0; i < shown; i++) {
        const rect = rows[i]?.getBoundingClientRect?.();
        if (!rect || rect.top >= window.innerHeight) break;
        if (rect.bottom <= 0) continue;
        const row = matches.findIndex(item => item.name === previous[i].name);
        if (row >= 0) position = { row, top: rect.top };
        break;
      }
    }
    let retained;
    if (!unchanged) {
      const list = get("results");
      if (keepPosition && shown) {
        // Reuse live controls, including any in-flight schema loads and copy feedback.
        retained = new Map(previous.slice(0, shown).map((item, i) => [item.name, list.children[i]]));
        for (const [name, node] of retained) {
          const focused = node.contains?.(document.activeElement);
          if (!focused && !node.querySelector?.("details[open]")) continue;
          const row = matches.findIndex(item => item.name === name);
          if (row < 0) continue;
          limit = Math.max(limit, row + 1);
          if (focused && !returnPosition) {
            const rect = node.getBoundingClientRect();
            if (rect.bottom > 0 && rect.top < window.innerHeight) position = { row, top: rect.top };
          }
        }
      } else list.replaceChildren();
      shown = 0;
    }
    let row = position?.row;
    // On a cold return the browser may already have the complete snapshot.
    if (position?.summary && index.scope !== "summary" && query) {
      const original = comparePrices(rankModels(index.models, parsed, type, onlyFree, true).flat());
      row = matches.indexOf(original[row]);
    }
    renderUntil(Math.max(limit, position?.shown || 0, (row ?? -1) + 1), retained);
    if (position && (!loadingDescriptions || position.summary)) {
      const { top } = position;
      if (!loadingDescriptions) returnPosition = undefined;
      if (row < 0 || row >= shown) return;
      const target = get("results").children[row];
      restoreAgentPreview(target, position, index.generated_at);
      if (position.commandsOpen) {
        const panel = target.querySelector("details");
        if (panel) panel.open = true;
      }
      requestAnimationFrame(() => {
        if (!target.isConnected) return;
        window.scrollBy(0, target.getBoundingClientRect().top - top);
        if (returnPosition === position) returnPosition = undefined;
      });
    }
  }

  class InvalidCatalogId extends Error {}
  class LocalIndexError extends Error {}

  async function readLocalIndex(file) {
    if (/\.zip$/i.test(file.name) || file.type === "application/zip") {
      throw new LocalIndexError(t("Extract the ZIP first, then select catalog/index.json inside the extracted folder.",
        "请先解压 ZIP，再选择解压目录中的 catalog/index.json。"));
    }
    const data = JSON.parse(await file.text());
    if (data?.scope === "free") {
      throw new LocalIndexError(t("This file only lists free models. Select catalog/index.json instead of free.json.",
        "这是免费模型子集。请选择 catalog/index.json，而非 free.json。"));
    }
    if (typeof data?.name === "string" && !data.models) {
      throw new LocalIndexError(t("This file describes one model. Select catalog/index.json outside the models folder.",
        "这是单个模型的详情文件。请返回 models 文件夹上一级，选择 catalog/index.json。"));
    }
    return validate(data);
  }

  function validate(data, freeOnly = false) {
    if (!freeOnly && data?.scope === "free") throw new Error();
    if (!Array.isArray(data?.models) || (!data.models.length && data.scope !== "free") ||
        (data.count !== undefined && data.count !== data.models.length) || typeof data.generated_at !== "string" ||
        !data.models.every(item => typeof item?.name === "string" && Array.isArray(item.tags) && item.tags.every(tag => typeof tag === "string") &&
          typeof item.record === "string" && typeof item.type === "string" && typeof item.vendor === "string" &&
          (!item.display_name || typeof item.display_name === "string"))) throw new Error();
    const ids = new Set();
    for (const { name } of data.models) {
      if (!name.trim() || ids.has(name)) throw new InvalidCatalogId();
      ids.add(name);
    }
    return data;
  }

  async function download(url, compressed, signal, freeOnly = false, refresh = false, onData) {
    const priority = url.endsWith("summary.json.gz") ? "high" :
      url.endsWith("descriptions.json.gz") ? "low" : "auto";
    const transfer = new AbortController();
    const stop = () => transfer.abort();
    if (signal.aborted) throw signal.reason;
    signal.addEventListener("abort", stop, { once: true });
    let idle;
    const progress = () => {
      clearTimeout(idle);
      idle = setTimeout(stop, 25000);
    };
    try {
      progress();
      let response = await fetch(url, {
        credentials: "omit", cache: refresh ? "no-cache" : "default",
        signal: transfer.signal, priority
      });
      if (!response.ok) throw Object.assign(new Error(), { status: response.status });
      // A slow but active download can take longer than 25 seconds.
      // Each competing transfer has its own inactivity deadline.
      progress();
      if (response.body && typeof TransformStream !== "undefined") {
        response = new Response(response.body.pipeThrough(new TransformStream({
          transform(chunk, controller) {
            if (chunk.byteLength) {
              onData?.();
              onData = null;
              progress();
            }
            controller.enqueue(chunk);
          }
        })));
      } else onData?.();
      return await decode(response, compressed, freeOnly);
    } finally {
      clearTimeout(idle);
      signal.removeEventListener("abort", stop);
    }
  }

  async function decode(response, compressed, freeOnly) {
    if (!compressed) {
      const data = await response.json();
      return freeOnly ? freeData(data) : validate(data);
    }
    const bytes = new Uint8Array(await response.arrayBuffer());
    // Some hosts already decode .gz assets via Content-Encoding.
    const stream = new Blob([bytes]).stream();
    const decoded = bytes[0] === 0x1f && bytes[1] === 0x8b
      ? stream.pipeThrough(new DecompressionStream("gzip")) : stream;
    return new Response(decoded).json();
  }

  function wantsFree() {
    return get("free").checked || parseQuery(get("query").value).free;
  }

  function useFreeSnapshot() {
    // The :free-only snapshot cannot resolve data API quota eligibility.
    return get("type").value !== "api" && wantsFree();
  }

  function freeData(data) {
    if (data?.scope !== "free" || !Array.isArray(data.models) || data.count !== data.models.length ||
        !data.models.every(item => item.name.endsWith(":free"))) throw new Error();
    return validate(data, true);
  }

  // Share only public catalog data across languages. No query or
  // local file contents are ever included in the cache key or response.
  const cacheName = "sandbase-cli-public-index-v1";
  function canCache() {
    try { return Boolean(globalThis.caches); } catch { return false; }
  }

  const summaryKey = source + "?part=summary";
  async function readCache(key = source) {
    try {
      const store = await caches.open(cacheName);
      const entry = await store.match(key);
      if (!entry) return;
      const { saved, backup, data } = await entry.json();
      const age = Date.now() - saved;
      const ttl = (backup ? 30 : 720) * 60000;
      if (typeof backup !== "boolean" || !Number.isFinite(age) || age < 0 || age >= ttl) return;
      if (key === summaryKey) {
        const revision = get("samples").dataset?.revision;
        if (!backup || !revision || data.revision !== revision || data.count !== data.models.length) return;
      }
      return { data: validate(data), backup, cached: true };
    } catch {
      // Storage may be unavailable, full or corrupt. Use the network instead.
    }
  }

  async function remember(result, key = source) {
    try {
      const store = await caches.open(cacheName);
      await store.put(key, Response.json({ ...result, saved: Date.now() }));
    } catch {
      // Persistence is optional and must never block the first search.
    }
  }

  const assets = zh ? "../../assets/" : "../assets/";

  async function completeSummary(summary, signal, refresh) {
    const extra = await downloadPart("search-descriptions.json.gz", signal, refresh);
    if (!extra) throw new Error("Descriptions unavailable");
    if (extra.revision !== summary.revision || extra.generated_at !== summary.generated_at ||
        !Array.isArray(extra.descriptions) || extra.descriptions.length !== summary.count ||
        !extra.descriptions.every(text => typeof text === "string")) throw new Error();
    const models = summary.models.map((item, i) => ({ ...item, description: extra.descriptions[i] }));
    const data = { ...summary, models };
    delete data.scope;
    return { data, backup: true };
  }

  function showSummary(summary, fromCache) {
    index = { ...summary, scope: "summary" };
    backup = true;
    cached = fromCache;
    search();
    get("submit").disabled = false;
  }

  function expandSummary(data) {
    if (!Array.isArray(data?.models)) throw new Error("Invalid summary");
    for (const row of data.models) {
      if (typeof row?.name !== "string") throw new Error("Invalid model name");
      if (row.record === undefined) row.record = "catalog/models/" + row.name + ".json";
      if (row.display_name === true) {
        const title = row.name.slice(row.name.indexOf("/") + 1).split(/[-_/]/)
          .map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(" ");
        row.display_name = row.vendor + " " + title;
      }
    }
    return validate(data);
  }

  async function downloadPart(file, signal, refresh, onData) {
    const url = assets + file;
    try {
      return await download(url, true, signal, false, refresh, onData);
    } catch (error) {
      // Retry the missing part once, never a cancelled request or invalid JSON.
      if (signal.aborted || !(error?.name === "TypeError" || error?.name === "AbortError" ||
          [502, 503, 504].includes(error?.status))) throw error;
      await new Promise(resolve => setTimeout(resolve, 450));
      return download(url, true, signal, false, true, onData);
    }
  }

  async function loadSummary(signal, refresh, page) {
    function checked(data) {
      const summary = expandSummary(data);
      if (typeof summary.revision !== "string" || !summary.revision || summary.count !== summary.models.length) throw new Error();
      if (page?.generatedAt && (summary.generated_at !== page.generatedAt || summary.revision !== page.revision)) {
        throw new Error("Snapshot changed during deployment");
      }
      return summary;
    }
    const file = "search-v2-summary.json.gz";
    if (refresh || globalThis.navigator?.connection?.saveData) {
      return checked(await downloadPart(file, signal, refresh));
    }
    // Only race the larger compatibility copy if no bytes have arrived.
    // A slow, active transfer should not pay for a second download.
    const attempt = new AbortController();
    const stop = () => attempt.abort();
    signal.addEventListener("abort", stop, { once: true });
    let timer;
    try {
      const deadline = new Promise(resolve => { timer = setTimeout(resolve, 5000); });
      const primary = downloadPart(file, attempt.signal, false, () => clearTimeout(timer)).then(checked);
      const early = await Promise.race([primary, deadline]);
      if (early) return early;
      if (signal.aborted) throw signal.reason;
      const alternate = download(assets + "search-summary.json.gz", true, attempt.signal).then(checked);
      return await Promise.any([primary, alternate]);
    } finally {
      stop();
      clearTimeout(timer);
      signal.removeEventListener("abort", stop);
    }
  }

  async function loadIndex(signal, freeOnly = false, refresh = false) {
    if (refresh && index?.scope === "summary") {
      try {
        return await completeSummary(index, signal, true);
      } catch {
        if (signal.aborted) throw signal.reason;
        // The published revision may have changed. Fetch a consistent pair below.
      }
    }
    let stale;
    const page = get("samples")?.dataset;
    if (!refresh && !freeOnly && canCache()) {
      let timer;
      const limit = new Promise(resolve => { timer = setTimeout(resolve, 350); });
      const lookup = readCache().then(async full => {
        if (full) return { full };
        return { partial: await readCache(summaryKey) };
      });
      const saved = await Promise.race([lookup, limit]);
      clearTimeout(timer);
      if (signal.aborted) throw signal.reason;
      if (saved?.full) {
        const { data, backup } = saved.full;
        const published = Date.parse(page?.generatedAt);
        const stored = Date.parse(data.generated_at);
        const replaced = backup && stored === published && page?.revision && data.revision !== page.revision;
        if (!Number.isFinite(published) || (stored >= published && !replaced)) return saved.full;
        // Keep the last usable index if the new deployment is unreachable.
        stale = saved.full;
      }
      if (saved?.partial) {
        showSummary(saved.partial.data, true);
        try {
          return await completeSummary(saved.partial.data, signal, false);
        } catch {
          if (signal.aborted) throw signal.reason;
          // The published files may have changed. Keep the usable rows while
          // trying the upstream index, without fetching the same summary again.
          return { data: await download(source, false, signal), backup: false };
        }
      }
    }
    // The free subset is already in the page. Keep its controls usable
    // while the small upstream index races the fallback deadline.
    let embedded;
    if (freeOnly && !refresh) {
      try {
        embedded = freeData(JSON.parse(get("free-index").textContent));
      } catch { /* A missing or invalid snapshot must not prevent a live lookup. */ }
      if (embedded) {
        index = embedded;
        backup = true;
        cached = false;
        search();
        get("submit").disabled = false;
      }
    }
    let start;
    const ready = new Promise(resolve => { start = resolve; });
    // Cold searches can use the local snapshot while the version probe runs.
    // Let explicit refreshes and data-saving connections favor upstream.
    const wait = refresh || globalThis.navigator?.connection?.saveData ? 1200 : 0;
    const delay = setTimeout(start, freeOnly ? 800 : wait);
    signal.addEventListener("abort", start, { once: true });
    const freeUrl = source.replace("index.json", "free.json");
    const fallback = ready.then(async () => {
      if (signal.aborted) throw signal.reason;
      if (freeOnly) {
        const data = embedded || freeData(JSON.parse(get("free-index").textContent));
        return { data, backup: true };
      }
      // Fetch priority alone cannot prevent descriptions from occupying the
      // connection first. Render searchable prices before requesting more data.
      const summary = await loadSummary(signal, refresh, page);
      if (!refresh && !signal.aborted && pending?.signal === signal) {
        showSummary(summary, false);
        if (canCache()) void remember({ data: summary, backup: true }, summaryKey);
      }
      return completeSummary(summary, signal, refresh);
    });
    async function upstream() {
      // free.json and index.json are generated together. Check the small file
      // before competing with the same-site snapshot for mobile bandwidth.
      if (!freeOnly && !refresh && page?.generatedAt && page.revision) {
        try {
          const version = await download(freeUrl, false, signal, true);
          if (version.generated_at === page.generatedAt) {
            start();
            return await fallback;
          }
        } catch {
          if (signal.aborted) throw signal.reason;
          // Probe or matching snapshot unavailable. Recover via the full index.
        }
      }
      const data = await download(freeOnly ? freeUrl : source, false, signal, freeOnly, refresh);
      if (!freeOnly && Date.parse(data.generated_at) < Date.parse(page?.generatedAt)) {
        // The upstream CDN may still serve the previous revision.
        start();
        try { return await fallback; }
        catch (error) {
          if (signal.aborted || index?.scope === "summary") throw error;
        }
      }
      return { data, backup: false };
    }
    const primary = upstream().catch(error => { start(); throw error; });
    try {
      const result = await Promise.any([primary, fallback]);
      if (stale && Date.parse(stale.data.generated_at) > Date.parse(result.data.generated_at)) return stale;
      return result;
    } catch (error) {
      if (stale && !signal.aborted && index?.scope !== "summary") return stale;
      throw error;
    } finally {
      clearTimeout(delay);
      signal.removeEventListener("abort", start);
    }
  }

  let pending;
  function revealStatus() {
    const notice = get("notice");
    get("edit").hidden = false;
    notice.focus({ preventScroll: true });
    notice.scrollIntoView({ block: "start" });
  }

  function activeFilters() {
    const active = [get("type"), get("price-sort")]
      .filter(control => control?.value)
      .map(control => ({ control, label: control.selectedOptions?.[0]?.textContent || control.value }));
    const free = get("free");
    if (free.checked) active.push({ control: free, label: ":free" });
    return active;
  }

  function syncFilters() {
    const active = activeFilters().map(({ label }) => label);
    const edit = get("edit");
    const bottom = get("edit-end");
    const action = active.length && !get("query").value.trim()
      ? t("Edit filters", "修改筛选") : t("Edit search", "修改搜索");
    if (edit) edit.textContent = action;
    if (bottom) bottom.textContent = action;
    const label = get("filter-label");
    if (!label) return;
    label.textContent = active.length ? [t("Filters", "筛选"), ...active].join(" · ")
      : t("Type, price order and free models", "类型、价格排序与免费筛选");
    get("clear-filters").hidden = !active.length;
  }

  function resetDirectory() {
    linkedFilters = false;
    pending?.abort();
    pending = null;
    if (index?.scope === "summary") index = null;
    sharedLimit = "";
    get("lookup").reset();
    syncFilters();
    if (get("comparison-notice")) get("comparison-notice").hidden = true;
    get("submit").disabled = false;
    matches = [];
    shown = 0;
    clearPreview();
    get("results").replaceChildren();
    get("notice").textContent = "";
    for (const id of ["edit", "more", "refresh", "cancel-download", "request-model"]) {
      if (get(id)) get(id).hidden = true;
    }
    resetRecovery();
    updateShare();
  }

  const exitLocal = get("exit-local");
  if (exitLocal) exitLocal.onclick = () => {
    if (get("file").disabled) return;
    get("file").value = "";
    index = localIndex = null;
    exitLocal.hidden = true;
    if (sharing) sharing.hidden = false;
    if (location.hash) history.replaceState(null, "", location.pathname + catalogPreference);
    resetDirectory();
    get("filter-error").hidden = true;
    get("notice").textContent = t("Local file cleared. Search the public catalog.", "已清除本地文件，可以搜索公开目录。");
    get("query").focus();
  };

  get("file").onchange = async () => {
    const file = get("file").files[0];
    if (!file) return;
    // Restore only public filters captured before reading. Never carry local edits back.
    const previous = localIndex ? null : {
      query: get("query").value, type: get("type").value,
      free: get("free").checked, sort: get("price-sort")?.value, limit: sharedLimit
    };
    detachFilters();
    resetRecovery();
    if (get("request-model")) get("request-model").hidden = true;
    if (get("sharing")) {
      get("sharing").hidden = true;
      get("sharing").open = false;
      get("share-output").replaceChildren();
    }
    if (get("cancel-download")) get("cancel-download").hidden = true;
    // A local selection supersedes even a remote response already being parsed.
    clearPreview();
    pending?.abort();
    pending = null;
    get("submit").disabled = true;
    get("file").disabled = true;
    if (exitLocal) exitLocal.hidden = true;
    get("refresh").hidden = true;
    get("results").replaceChildren();
    get("more").hidden = true;
    index = null;
    get("notice").textContent = t("Reading local catalog…", "正在读取本地目录…");
    revealStatus();
    try {
      backup = false;
      cached = false;
      index = await readLocalIndex(file);
      localIndex = index;
      if (exitLocal) exitLocal.hidden = false;
      search();
    } catch (error) {
      index = localIndex = null;
      get("file").value = "";
      resetDirectory();
      if (previous) {
        get("query").value = previous.query;
        get("type").value = previous.type;
        get("free").checked = previous.free;
        if (get("price-sort")) get("price-sort").value = previous.sort;
        sharedLimit = previous.limit;
        syncFilters();
      }
      if (get("sharing")) get("sharing").hidden = false;
      get("notice").textContent = error instanceof LocalIndexError ? error.message : error instanceof InvalidCatalogId
        ? t("The file contains duplicate or blank IDs. Choose a fresh catalog/index.json from the SandBase ZIP.",
            "文件含有重复或空白 ID，请从最新的 SandBase 压缩包中选择 catalog/index.json。")
        : t("Choose catalog/index.json from the SandBase ZIP.", "请选择 SandBase 压缩包中的 catalog/index.json。");
    } finally {
      get("submit").disabled = false;
      get("file").disabled = false;
    }
  };

  const catalogLink = /^https:\/\/sandbaseai\.github\.io\/cli\/(?:zh\/)?catalog\/(?:\?[^#]*)?#filters=(.*)$/;
  // Share search terms, not raw URLs, credentials or unparsed shell commands.
  // Recognized model links and commands become IDs on form submission.
  function unsafeToShare(value) {
    const text = searchText(value);
    return /:\/\/|\b(?:bearer\s+|authorization\s*:|cookie\s*:|(?:[a-z0-9]+_)*(?:api[-_]?key|access[-_]?token|token|password|secret)["']?\s*[:=])|(?:^|[^\w])(?:sk-|sb_|npm_|ghp_|github_pat_)[\w-]{6,}/i.test(text) ||
      /^(?:\$\s*)?(?:sandbase(?:\.cmd)?\s+(?:inspect|llm)|npx(?:\.cmd)?|curl|python3?|py -3)\s+.*(?:--|@sandbaseai\/cli|examples\/python\/)/i.test(text) ||
      /(?:^|\s)--(?:api-key|key|token|password)(?:=|\s)/i.test(text);
  }

  function readFilters(raw) {
    // URLSearchParams normally replaces truncated UTF-8 with a replacement character.
    try { decodeURIComponent(raw); } catch { return; }
    const fields = raw.split("&", 6);
    if (raw.startsWith("?") || fields.length > 5 || fields.some(part => !part.includes("="))) return;
    const filters = new URLSearchParams(raw);
    const q = filters.get("q") || "";
    const type = filters.get("type") || "";
    const free = filters.get("free");
    const sort = filters.get("sort");
    const limit = filters.get("limit");
    if (q.length > 256 || unsafeToShare(q) || catalogLink.test(q.trim()) || (!q.trim() && !type && !free && !sort) ||
        (limit !== null && !/^(?:[1-9][0-9]?|100)$/.test(limit)) ||
        (sort !== null && !["call", "input", "output"].includes(sort)) ||
        (free !== null && free !== "1") ||
        !Array.from(get("type").options).some(option => option.value === type) ||
        [...filters.keys()].some(key => !["q", "type", "free", "sort", "limit"].includes(key) || filters.getAll(key).length !== 1)) return;
    return { filters, query: q, type, free, sort, limit };
  }

  // Rebuild a local link from calculation fields only. Never navigate to pasted URLs.
  function comparisonLink(value) {
    if (!/^https:\/\/sandbaseai\.github\.io\/cli\/(?:zh\/)?text-cost\/\?[^#\s\\]+#/.test(value)) return;
    const url = new URL(value);
    const fragment = new URLSearchParams(url.hash.slice(1));
    if (!fragment.has("compare")) return;
    if (url.searchParams.has("filter") || (fragment.has("filter") && !fragment.get("filter")) ||
        fragment.get("compare") || [...fragment.keys()].some(key =>
      !["compare", "filter", "catalog"].includes(key) || fragment.getAll(key).length !== 1)) return false;
    const counts = estimateCounts(url.searchParams);
    if (!counts) return false;
    const filter = fragment.get("filter") || "";
    const stamp = fragment.get("catalog");
    if (!/^[A-Za-z0-9._:/-]{0,160}$/.test(filter) ||
        (stamp !== null && (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(stamp) || !Number.isFinite(Date.parse(stamp))))) return false;
    const fields = new URLSearchParams();
    if (filter) fields.set("filter", filter);
    if (stamp) fields.set("catalog", stamp);
    const selected = url.searchParams.get("model");
    if (url.searchParams.getAll("model").length > 1 ||
        (selected && (!safeId(selected) || !selected.toLowerCase().includes(filter.toLowerCase())))) return false;
    const highlight = selected ? "model=" + encodeURIComponent(selected) + "&" : "";
    return "../text-cost/?" + highlight + counts + (exampleChoices ? "&" + exampleChoices : "") +
      "#compare" + (fields.toString() ? "&" + fields : "");
  }

  function offerRetry(message) {
    resultNotice = message;
    get("notice").textContent = message;
    if (get("preview").hidden) preview();
    get("refresh").textContent = t("Retry search", "重新搜索");
    get("refresh").hidden = false;
  }

  async function submit(event, refresh = false) {
    event.preventDefault();
    get("filter-error").hidden = true;
    if (get("request-model")) get("request-model").hidden = true;
    resetRecovery();
    // Examples and complete commands define their own filters. Keep the catalog source.
    const value = joinCommandLines(get("query").value.trim());
    const comparison = comparisonLink(value);
    if (get("comparison-notice")) get("comparison-notice").hidden = true;
    if (!event.submitter?.value && comparison !== undefined) {
      const notice = get(comparison ? "comparison-notice" : "filter-error");
      notice.hidden = false;
      if (comparison) get("open-comparison").href = comparison;
      (comparison ? get("open-comparison") : notice).focus();
      return;
    }
    const inspected = inspectionQuery(value);
    if (!refresh) pastedField = event.submitter?.value ? undefined : offlineInspection(value);
    const offlineSearch = offlinePrefix.test(value)
      && /^--search "([^"\s]+)"(?: --json)?$/.exec(value.replace(offlinePrefix, ""));
    const link = catalogLink.exec(offlineSearch ? offlineSearch[1] : value);
    let preset;
    if (event.submitter?.value) {
      preset = { query: event.submitter.value };
    } else if (link) {
      preset = readFilters(link[1]);
      if (!preset) {
        const warning = get("filter-error");
        warning.hidden = false;
        warning.focus();
        return;
      }
    } else if (inspected !== value) {
      preset = { query: inspected };
      const check = exampleCheck(value);
      const sdk = value.startsWith("https://sandbaseai.github.io/cli/") && new URL(value).pathname.endsWith("/sdk-offline/");
      if (check || sdk) {
        const settings = new URLSearchParams(preferences);
        const source = sdk ? new URL(value).searchParams : null;
        const lang = check ? check.language : source.get("lang");
        if (lang && lang !== "python") settings.set("lang", lang);
        if (check ? check.windows : source.get("python") === "py") settings.set("python", "py");
        else settings.delete("python");
        pastedExample = { id: inspected, settings: settings.toString() };
      } else pastedExample = undefined;
    } else if (searchPrefix.test(value) || offlinePrefix.test(value) || checkPrefix.test(value)) {
      const pasted = offlinePrefix.test(value) ? offlineKeywords(value) : searchPrefix.test(value) && pastedSearch(value);
      if (!pasted) {
        clearPreview();
        get("results").replaceChildren();
        get("more").hidden = true;
        shown = 0;
        get("notice").textContent = checkPrefix.test(value)
          ? t("Paste a model ID, MCP tool name or complete offline example check command.", "请粘贴模型 ID、MCP 工具名或完整的离线示例检查命令。")
          : offlinePrefix.test(value)
          ? t("Paste a filter link or the ID after --show. For local searches, remove --remote and use each filter once. Limit: 1–100.",
              "可直接粘贴筛选链接或 --show 后的 ID。粘贴本地搜索命令时请去掉 --remote，每个筛选项只写一次，--limit 填 1 到 100。")
          : t('Paste just the keywords or use sandbase search "web search" -t api.',
              '请只粘贴关键词，或使用 sandbase search "网页搜索" -t api。');
        revealStatus();
        return;
      }
      preset = pasted;
    }
    if (preset) {
      detachFilters();
      clearPreview();
      sharedLimit = preset.limit || "";
      get("type").value = preset.type || "";
      get("free").checked = preset.free === "1";
      if (get("price-sort")) get("price-sort").value = preset.sort || "";
      get("query").value = preset.query;
      updateShare();
    }
    syncFilters();
    const parsed = parseQuery(get("query").value);
    const scope = embeddedScope(parsed);
    // A new shortcut can be answered locally even if the previous network
    // search has not returned its first rows. Leave local file reads alone.
    const canSwitch = pending && !index && !refresh && (
      (scope && get("samples")?.dataset?.generatedAt && embeddedModels(scope).length) ||
      (useFreeSnapshot() && get("free-index")?.textContent)
    );
    if (canSwitch || (index?.scope === "free" && !useFreeSnapshot()) ||
        (["llm", "embedding", "quota"].includes(index?.scope) && index.scope !== scope)) {
      pending?.abort();
      pending = null;
      index = null;
      get("submit").disabled = false;
      if (get("cancel-download")) get("cancel-download").hidden = true;
      get("results").replaceChildren();
      get("more").hidden = true;
    }
    if (!index && !pending && !refresh && !get("submit").disabled && scope && get("samples")?.dataset?.generatedAt) {
      const models = embeddedModels(scope);
      if (models.length) {
        index = { scope, generated_at: get("samples").dataset.generatedAt, models };
        backup = true;
        cached = false;
      }
    }
    if (pending && !refresh) {
      if (index?.scope === "summary" || index?.scope === "free") search();
      else if (!index) preview();
      return revealStatus();
    }
    if (index && !refresh) {
      search();
      revealStatus();
      return;
    }
    if (get("submit").disabled) return revealStatus();
    get("refresh").hidden = true;
    get("submit").disabled = true;
    get("notice").textContent = t("Loading the public catalog… You can open a local file below instead.", "正在加载公开目录… 也可以在下方直接打开本地文件。");
    revealStatus();
    const request = new AbortController();
    pending = request;
    // Bound the whole attempt even when a server trickles bytes indefinitely.
    const timer = setTimeout(() => request.abort(), 180000);
    const cancel = get("cancel-download");
    if (cancel) {
      cancel.hidden = false;
      cancel.onclick = () => {
        if (pending !== request) return;
        request.abort();
        pending = null;
        cancel.hidden = true;
        get("submit").disabled = false;
        if (index) search(true);
        else {
          offerRetry(t("Download stopped. Search again or open a local index.", "已停止下载。可重新搜索或打开本地索引。"));
        }
        // The stop button is now hidden. Keep keyboard users in the result controls.
        (get("refresh").hidden ? get("notice") : get("refresh")).focus();
      };
    }
    // Retrying the same download should not collapse open preview commands.
    if (!refresh && !index && (event.currentTarget !== get("refresh") || get("preview").hidden)) preview();
    try {
      let result = await loadIndex(request.signal, !refresh && useFreeSnapshot(), refresh);
      if (pending !== request) return;
      // A different shortcut may be selected while the free subset is loading.
      if (result.data.scope === "free" && !useFreeSnapshot()) result = await loadIndex(request.signal);
      if (pending !== request) return;
      request.abort();
      // Keep expanded commands and keyboard focus if the visible snapshot
      // is current, or the network returned an older or undated copy.
      if (index?.scope === "free" && result.data.scope === "free") {
        const current = Date.parse(index.generated_at);
        const incoming = Date.parse(result.data.generated_at);
        if (index === result.data || (Number.isFinite(current) &&
            (!Number.isFinite(incoming) || incoming <= current))) return;
      }
      if (refresh && index && Date.parse(index.generated_at) > Date.parse(result.data.generated_at)) {
        search(true);
        get("notice").textContent += t(" · Kept the newer cached snapshot.", " · 已保留日期较新的缓存快照。");
        return;
      }
      const sameSnapshot = backup && index?.revision && index.revision === result.data.revision &&
        index.generated_at === result.data.generated_at &&
        (index.scope === "summary" || index.scope === result.data.scope);
      backup = result.backup;
      cached = Boolean(result.cached);
      if (!cached && result.data.scope !== "free" && canCache()) void remember(result);
      index = result.data;
      search(sameSnapshot);
    } catch {
      if (pending !== request) return;
      if (index?.scope === "summary") {
        get("submit").disabled = false;
        pending = null;
        search(true);
        return;
      }
      if (refresh && index) {
        search(true);
        get("notice").textContent += t(" · Refresh failed. Kept the cached results.", " · 刷新失败，已保留缓存结果。");
        return;
      }
      index = null;
      offerRetry(t("Could not load the catalog. Retry or use the offline instructions below.", "目录加载失败，请重试或使用下方离线命令。"));
    } finally {
      if (cancel && (!pending || pending === request)) cancel.hidden = true;
      clearTimeout(timer);
      if (pending === request) {
        pending = null;
        get("submit").disabled = false;
      }
    }
  }
  const sharing = get("sharing");
  const language = get("language");
  const alternate = (zh ? "../../catalog/" : "../zh/catalog/") + catalogPreference;
  if (catalogPreference) resetLanguage();
  // Carry only validated public links across languages. Never add typed or local searches to history.
  function resetLanguage() {
    if (language) language.href = alternate;
  }
  let jsonSearch = false;
  function detachFilters() {
    linkedFilters = false;
    returnPosition = undefined;
    resetLanguage();
    // Once the form diverges, reloading or copying the old fragment would
    // reopen unrelated results. Only explicit sharing should encode edits.
    if (typeof location !== "undefined" && /^#filters(?:=|$)/.test(location.hash)) {
      history.replaceState(history.state, "", location.pathname + catalogPreference);
    }
  }

  function updateShare() {
    if (!sharing?.open || sharing.hidden) return;
    const output = get("share-output");
    output.replaceChildren();
    const value = get("query").value.trim();
    if (comparisonLink(value) !== undefined || catalogLink.test(value) || searchPrefix.test(value) || offlinePrefix.test(value) || checkPrefix.test(value) || inspectionQuery(value) !== value) {
      output.textContent = t("Search first to share just the filters.", "请先搜索，再分享筛选条件。");
      return;
    }
    const normalized = searchText(value);
    const q = safeId(normalized) || toolName.test(normalized) ? normalized : value;
    const type = get("type").value;
    const free = get("free").checked;
    const sort = get("price-sort")?.value;
    if (!q && !type && !free && !sort) {
      output.textContent = t("Enter a keyword or choose a filter first.", "请先输入关键词或选择筛选条件。");
      return;
    }
    if (q.length > 256) {
      output.textContent = t("Shorten the search to 256 characters to share it.", "分享时请将关键词缩短到 256 个字符以内。");
      return;
    }
    if (unsafeToShare(q)) {
      output.textContent = t("Share only a model ID or search terms. Remove URLs, commands and credentials.",
        "请只分享模型 ID 或搜索词，移除网址、命令和凭据。");
      return;
    }
    // Never forward the current query string, URL fragment or local file data.
    const filters = new URLSearchParams();
    if (q) filters.set("q", q);
    if (type) filters.set("type", type);
    if (free) filters.set("free", "1");
    if (sort) filters.set("sort", sort);
    if (sharedLimit) filters.set("limit", sharedLimit);
    const fragment = "#filters=" + filters;
    const link = new URL("./", location.href).href + fragment;
    const code = element("code", link);
    const other = element("a", t("Open in Chinese", "用英文打开"), alternate + fragment);
    output.append(code, element("br", ""), copyButton(t("Copy link", "复制链接"), code, t("Search filters", "搜索条件")), other);
    // Use only the canonical host and URL-encoded filters in shell snippets.
    const path = zh ? "zh/" : "";
    const url = "https://sandbaseai.github.io/cli/" + path + "catalog/" + fragment;
    const search = launcher + ' examples/python/import_catalog.py --search "' + url + '"';
    const command = element("code", search + (jsonSearch ? " --json" : ""));
    const copy = copyButton(t("Copy offline search", "复制离线搜索命令"), command, "Python");
    const format = element("label", "");
    format.className = "inspect-choice";
    const checkbox = element("input", "");
    checkbox.type = "checkbox";
    checkbox.checked = jsonSearch;
    checkbox.onchange = () => {
      jsonSearch = checkbox.checked;
      command.textContent = search + (jsonSearch ? " --json" : "");
      copy.resetFeedback();
    };
    format.append(checkbox, element("span", t("Return results as JSON", "以 JSON 格式返回结果")));
    const guide = "https://github.com/sandbaseai/sandbase/blob/main/docs/guides/offline-catalog" + (zh ? ".zh-CN" : "") + ".md";
    output.append(
      offlineHint(t("Run from the SandBase repository root using your local snapshot.", "在 SandBase 仓库根目录运行，用本地快照搜索。")),
      format, command, copy,
      element("a", t("Offline catalog guide", "离线目录指南"), guide)
    );
  }

  if (get("filters")) {
    get("clear-filters").onclick = () => {
      get("type").value = get("price-sort").value = "";
      get("free").checked = false;
      sharedLimit = "";
      filtersChanged();
      get("query").focus();
    };
    get("filters").open = globalThis.matchMedia?.("(min-width: 641px)").matches ?? false;
    syncFilters();
  }
  function filtersChanged() {
    syncFilters();
    if (get("comparison-notice")) get("comparison-notice").hidden = true;
    get("filter-error").hidden = true;
    detachFilters();
    resetRecovery();
    updateShare();
    // Retry and refresh belong to the prior search. Preserve local file errors.
    get("refresh").hidden = true;
    if (shown || (resultNotice && resultNotice === get("notice").textContent)) {
      resultNotice = "";
      if (get("request-model")) get("request-model").hidden = true;
      matches = [];
      shown = 0;
      get("results").replaceChildren();
      get("more").hidden = true;
      get("notice").textContent = t("Search again to apply your changes.", "搜索条件已更改，请重新搜索。");
    }
    if (pending && !index) preview();
    else clearPreview();
  }
  // Single-line inputs discard line breaks before the input event.
  get("query").onpaste = event => {
    const field = get("query");
    if (field.selectionStart !== 0 || field.selectionEnd !== field.value.length) return;
    const raw = event.clipboardData?.getData("text/plain").trim();
    if (!raw || !/[\r\n]/.test(raw)) return;
    const value = joinCommandLines(raw);
    if (/[\r\n]/.test(value) || value === raw) return;
    if (searchPrefix.test(value) ? !pastedSearch(value) :
        inspectionQuery(value) === value && !(offlinePrefix.test(value) && offlineKeywords(value))) return;
    event.preventDefault();
    field.value = value;
    field.dispatchEvent(new Event("input", { bubbles: true }));
  };
  get("lookup").oninput = event => {
    if (event?.target === get("query")) {
      sharedLimit = "";
      pastedExample = pastedField = undefined;
    }
    filtersChanged();
  };
  get("lookup").onsubmit = event => submit(event);
  get("refresh").onclick = event => submit(event, Boolean(index));
  // Reuse the edit action so filter-only searches and shared links keep their state.
  get("results").onkeydown = event => {
    if (event.key !== "Escape" || event.defaultPrevented || event.isComposing ||
        event.ctrlKey || event.metaKey || event.shiftKey || event.altKey ||
        event.target.closest?.("input, textarea, select, [contenteditable], [role=dialog]")) return;
    const edit = get("edit");
    if (!edit || edit.hidden) return;
    event.preventDefault();
    edit.click();
  };
  const skipResults = get("skip-results");
  if (skipResults) {
    skipResults.hidden = false;
    skipResults.onclick = () => get("more").focus();
  }
  const skipBatch = element("button");
  skipBatch.type = "button";
  skipBatch.className = "skip-batch";
  skipBatch.onclick = () => (get("more").hidden ? get("edit-end") : get("more")).focus();
  get("more").onclick = () => {
    const first = shown;
    renderUntil(first + 15);
    // Preserve paging only on an already validated language link. Never
    // serialize form values or change the limit used for offline commands.
    if (linkedFilters && language && !usingLocalFile()) {
      const raw = language.href.split("#filters=")[1];
      const parsed = raw && readFilters(raw);
      if (parsed) {
        parsed.filters.set("limit", String(Math.min(shown, 100)));
        language.href = alternate + "#filters=" + parsed.filters;
      }
    }
    // The button moves below the new rows, or disappears on the last page.
    // Start reading at the ID without adding another tab stop to every row.
    const row = get("results").children[first];
    const id = row?.children[0];
    if (!id) return;
    // Move one shortcut with the reading position, including the final batch.
    const editLabel = get("edit-end").textContent;
    skipBatch.textContent = get("more").hidden
      ? t("Skip to " + editLabel, "跳至“" + editLabel + "”")
      : skipResults.textContent;
    row.insertBefore(skipBatch, row.children[1]);
    id.tabIndex = -1;
    id.focus({ preventScroll: true });
    id.scrollIntoView({ block: "nearest" });
  };

  // Keep the static directory usable until all search handlers are installed.
  const interactive = get("interactive-directory");
  const fallback = get("static-directory");
  if (interactive && fallback) {
    const skip = get("skip-directory");
    if (skip) skip.href = "#query";
    interactive.hidden = false;
    fallback.hidden = true;
  }
  if (sharing && typeof location !== "undefined") {
    // Focusing the query must not replace a shared filter fragment before an edit.
    for (const link of document.querySelectorAll('a[href="#query"]')) {
      link.addEventListener("click", event => {
        if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        const filter = (link.id === "edit" || link.id === "edit-end") && !get("query").value.trim() && activeFilters()[0];
        if (filter) {
          event.preventDefault();
          get("filters").open = true;
          filter.control.focus({ preventScroll: true });
          get("query").scrollIntoView({ block: "start" });
          filter.control.scrollIntoView({ block: "nearest" });
          return;
        }
        if (!linkedFilters) return;
        event.preventDefault();
        const query = get("query");
        query.focus({ preventScroll: true });
        query.scrollIntoView({ block: "start" });
      });
    }
    sharing.hidden = false;
    sharing.ontoggle = updateShare;
    function restoreFilters() {
      resetLanguage();
      const warning = get("filter-error");
      warning.hidden = true;
      function invalidLink() {
        warning.hidden = false;
        warning.focus();
      }
      if (usingLocalFile()) return;
      // Back to the unfiltered directory. Leave manual edits and local files alone.
      if (!location.hash && linkedFilters) {
        resetDirectory();
        return;
      }
      if (location.hash === "#sdk") {
        if (language) language.href = alternate + "#sdk";
        return;
      }
      if (location.hash === "#filters") return invalidLink();
      if (!location.hash.startsWith("#filters=")) return;
      const raw = location.hash.slice(9);
      const parsed = readFilters(raw);
      if (!parsed) return invalidLink();
      const { filters, query: q, type, free, sort, limit } = parsed;
      linkedFilters = true;
      sharedLimit = limit || "";
      get("query").value = q;
      get("type").value = type;
      if (get("price-sort")) get("price-sort").value = sort || "";
      get("free").checked = free === "1";
      updateShare();
      get("lookup").requestSubmit();
      if (language) language.href = alternate + "#filters=" + filters;
    }
    function hasSearchFilters() {
      return Boolean(get("query").value.trim() || get("type").value ||
        get("free").checked || get("price-sort")?.value);
    }
    // Remember layout, paging and the preview client for this snapshot. The browser owns form
    // restoration. Never persist typed keywords, model IDs or local file contents.
    get("results").addEventListener?.("click", event => {
      if (!event.target.closest("a") || usingLocalFile() || event.ctrlKey || event.metaKey || event.shiftKey) return;
      const item = event.target.closest("li");
      const row = Array.prototype.indexOf.call(get("results").children, item);
      if (row < 0) return;
      const top = item.getBoundingClientRect().top;
      const commandsOpen = Boolean(item.querySelector("details")?.open);
      const position = { row, top, shown, sharedLimit, commandsOpen,
        summary: index?.scope === "summary", unfiltered: !hasSearchFilters() };
      const agent = item.querySelector("select.agent-preview")?.value;
      if (agent && index?.generated_at && agentChoices(matches[row].name).some(([, id]) => id === agent)) {
        position.previewAgent = agent;
        position.snapshot = index.generated_at;
      }
      history.replaceState({ ...history.state, catalogPosition: position }, "");
    });
    window.addEventListener("pageshow", event => {
      const position = history.state?.catalogPosition;
      if (position) {
        const state = { ...history.state };
        delete state.catalogPosition;
        history.replaceState(state, "");
      }
      if (event.persisted) {
        syncRunner(inspectionPrefix());
        return;
      }
      if (performance.getEntriesByType("navigation")[0]?.type !== "back_forward") return;
      if (!position) return;
      // Form values are restored after pageshow on a cold history traversal.
      setTimeout(() => {
        // A blank form can mean either "browse all" or a lost filtered search.
        if (usingLocalFile() || (!position.unfiltered && !hasSearchFilters())) return;
        returnPosition = position;
        sharedLimit = position.sharedLimit;
        get("lookup").requestSubmit();
      }, 0);
    });
    window.addEventListener("hashchange", restoreFilters);
    restoreFilters();
  }
})();
