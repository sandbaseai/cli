(() => {
  const zh = document.documentElement.lang.startsWith("zh");
  const t = (en, cn) => zh ? cn : en;
  const client = document.querySelector("#client");
  const steps = document.querySelector("#steps");

  let copyRevision = 0;
  let clearCopyFeedback;
  function addCopy(pre, label, anchor = pre) {
    const button = document.createElement("button");
    button.type = "button";
    const compact = Boolean(client);
    const status = compact ? document.createElement("span") : null;
    if (status) {
      status.className = "copy-status";
      status.setAttribute("role", "status");
      const wrapper = document.createElement("div");
      wrapper.className = "command-wrap";
      pre.before(wrapper);
      wrapper.append(pre, status);
      if (pre.classList?.contains("install-commands") || pre.closest?.("#model-check")) {
        const caption = document.createElement("span");
        caption.textContent = label;
        button.append(caption);
      }
      button.title = label;
      button.setAttribute("aria-label", label);
    } else button.textContent = label;
    let timer;
    if (!status) button.setAttribute("aria-live", "polite");
    function resetFeedback() {
      clearTimeout(timer);
      if (status) {
        delete button.dataset.feedback;
        status.textContent = "";
      } else button.textContent = label;
      if (clearCopyFeedback === resetFeedback) clearCopyFeedback = undefined;
    }
    button.onclick = async () => {
      const current = ++copyRevision;
      clearCopyFeedback?.();
      const text = pre.textContent;
      let copied = false;
      try {
        await navigator.clipboard.writeText(text);
        copied = true;
      } catch { /* Try manual selection only while the command is still visible. */ }
      if (current !== copyRevision || !pre.isConnected || pre.textContent !== text ||
          pre.closest("details:not([open])") || !pre.getClientRects().length || !button.getClientRects().length) return;
      let message = t("Copied", "已复制");
      if (!copied) {
        const selection = window.getSelection();
        selection?.selectAllChildren(pre);
        message = selection?.toString() === text
          ? t("Selected — copy manually", "已选中，请手动复制")
          : t("Select the text and copy it manually", "请选中文字并手动复制");
      }
      if (status) {
        status.textContent = message;
        button.dataset.feedback = copied ? "copied" : "manual";
      } else button.textContent = message;
      clearCopyFeedback = resetFeedback;
      timer = setTimeout(resetFeedback, 3000);
    };
    anchor.after(button);
    return button;
  }

  // Accept one public catalog ID, never arbitrary shell arguments.
  const params = new URLSearchParams(location.search);
  const ids = params.getAll("model");
  let windows = params.getAll("shell").length === 1 && params.get("shell") === "cmd";
  const originals = new Map();
  function renderLaunchers() {
    // Keep the guard outside the separately copyable version command.
    for (const join of document.querySelectorAll(".install-commands .install-join")) {
      join.textContent = windows ? "; if ($?) {" : " &&";
      join.parentElement.querySelector(".install-end").textContent = windows ? " }" : "";
    }
    for (const code of document.querySelectorAll("code[data-windows-launcher], .quota-guide code, .search-guide pre[data-copy] code, .client-guide main code, .install-commands code, #compat pre code")) {
      if (code.closest?.("#trace-reader")) continue;
      if (!originals.has(code)) originals.set(code, code.textContent);
      const text = originals.get(code);
      code.textContent = windows ? text.replace(/^(npm|npx|sandbase) /gm, "$1.cmd ") : text;
      const button = code.closest?.("pre")?.nextElementSibling;
      if (button?.dataset?.feedback) {
        delete button.dataset.feedback;
        button.nextElementSibling.textContent = "";
      }
    }
  }
  if (windows) renderLaunchers();
  const validId = value => value.length <= 160 && /^[a-zA-Z0-9][a-zA-Z0-9._:-]*(?:\/[a-zA-Z0-9._:-]+)+$/.test(value)
    && !value.split("/").some(part => part === "." || part === "..");
  const validReference = value => validId(value) ||
    (value.length <= 169 && /^sandbase_[a-z0-9]+(?:_[a-z0-9]+)*$/.test(value));
  function toolFor(name) {
    return "sandbase_" + name.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/_$/, "");
  }
  const freeLookup = document.querySelector("#free-lookup");
  const model = ids.length === 1 && validId(ids[0]) && (!freeLookup || ids[0].endsWith(":free")) ? ids[0] : "";
  const clients = params.getAll("client");
  const selected = clients.length === 1 && /^[a-z0-9-]{1,48}$/.test(clients[0]) ? clients[0] : "";
  const knownClients = new Set(["codex", "claude-code", "cursor", "windsurf", "gemini-cli", "opencode", "hermes", "openclaw", "cursor-cli", "warp", "kimi-cli", "minimax-code", "rovo", "qwen-code", "kiro", "kiro-cli", "amp", "crush", "iflow-cli", "antigravity", "trae", "qoder", "workbuddy", "pi", "claude-desktop", "cowork", "chatgpt"]);
  if (freeLookup && model) {
    freeLookup.querySelector("code").textContent = model;
    freeLookup.hidden = false;
    document.querySelector("#free-options").hidden = true;
    if (model === "sandbase/upscale-image-air:free") {
      document.querySelector("#free-image").hidden = false;
      document.querySelector("#free-chat").hidden = true;
      if (knownClients.has(selected)) {
        for (const command of document.querySelectorAll("#free-image code[data-windows-launcher]")) {
          command.textContent += " --client " + selected;
        }
      }
    }
  }
  let python = params.getAll("python").length === 1 && params.get("python") === "py" ? "py -3" : "python3";

  const quota = document.querySelector("#quota-command");
  const keyGuide = document.querySelector("#key-guide");
  const exampleLanguage = params.getAll("lang").length === 1 && ["js", "go"].includes(params.get("lang"))
    ? params.get("lang") : "python";
  const offlineRecord = document.querySelector("#offline-record");
  if (offlineRecord && model) {
    offlineRecord.querySelector("code").textContent = model;
    offlineRecord.hidden = false;
  }
  async function loadExamples(scriptUrl, requested = false) {
    if (!scriptUrl || typeof fetch !== "function" || (!requested && navigator.connection?.saveData)) return;
    // Only fetch the shared asset, never the ID from the address bar.
    const asset = new URL("search-v2-summary.json.gz", scriptUrl);
    const signal = globalThis.AbortSignal?.timeout?.(10000);
    const response = await fetch(asset, { signal, credentials: "omit", referrerPolicy: "no-referrer", priority: "low" });
    if (!response.ok) return;
    const bytes = new Uint8Array(await response.arrayBuffer());
    const data = bytes[0] === 0x1f && bytes[1] === 0x8b
      ? await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).json()
      : JSON.parse(new TextDecoder().decode(bytes));
    if (!data.models?.length) return;
    const records = new Map();
    const upcoming = new Map();
    for (const row of data.models) {
      const pending = row.status === "coming_soon" || row.tags?.includes("coming-soon");
      if (pending) upcoming.set(row.name, row.type);
      records.set(row.name, pending ? null : row.type);
    }
    return { records, upcoming };
  }

  function relatedFilters(id, type, records) {
    if (!type) return "";
    const prefix = id.split("/")[0] + "/";
    for (const [name, kind] of records) {
      if (kind === type && name.startsWith(prefix)) {
        return "filters=" + new URLSearchParams({ q: prefix, type });
      }
    }
    return "";
  }

  const windowsReturn = document.querySelector("#windows-return");
  let currentId = model;
  const exampleUrl = id => "https://github.com/sandbaseai/sandbase/blob/main/docs/models/" +
    id.replaceAll(":", "~3A") + ".md#call-it";
  // Only support a fixed local destination. Never forward an edited ID.
  const fromQuota = params.getAll("return").length === 1 && params.get("return") === "quota";
  function quotaReturn() {
    return fromQuota && currentId === model;
  }
  function returnAction(link, arrow = "") {
    if (quotaReturn()) {
      const url = new URL("api-quota/", location.href);
      if (model) url.searchParams.set("model", model);
      if (client.value) url.searchParams.set("client", client.value);
      if (windows) url.searchParams.set("shell", "cmd");
      if (python === "py -3") url.searchParams.set("python", "py");
      if (exampleLanguage !== "python") url.searchParams.set("lang", exampleLanguage);
      link.href = url.href;
      link.textContent = t("Return to API quota", "返回查询 API 额度") + arrow;
    } else {
      link.href = "#inspect";
      link.textContent = t("Return to pricing and inputs", "返回查看价格与参数") + arrow;
    }
  }
  // Search examples own their model and filters. Forward only setup choices.
  function syncSearchLinks() {
    for (const link of document.querySelectorAll("a[data-search-context]")) {
      const url = new URL(link.href);
      if (exampleLanguage !== "python") {
        url.searchParams.set("lang", exampleLanguage);
      }
      const id = link.dataset.searchContext || (client ? client.value : selected);
      if (id) url.searchParams.set("client", id);
      else url.searchParams.delete("client");
      if (windows) url.searchParams.set("shell", "cmd");
      else if (client) url.searchParams.delete("shell");
      if (python === "py -3") url.searchParams.set("python", "py");
      else url.searchParams.delete("python");
      link.href = url.href;
    }
  }
  if (!client) syncSearchLinks();
  const clientGuide = document.querySelector("body.client-guide");
  const guideReturn = document.querySelector("#quota-guide-return") ||
    document.querySelector("#auth-guide-return") || document.querySelector("#free-guide-return");
  const guideNames = new Map([
    ["codex", "Codex"], ["claude-code", "Claude Code"], ["cursor", "Cursor"],
    ["gemini-cli", "Gemini CLI"], ["hermes", "Hermes"], ["openclaw", "OpenClaw"],
    ["minimax-code", "MiniMax Code"], ["rovo", "Rovo CLI"],
  ]);
  if (guideReturn && guideNames.has(selected)) {
    const name = guideNames.get(selected);
    const section = keyGuide ? "#sign-in" : "#verify";
    guideReturn.href = new URL("../guides/" + selected + "/" + section, location.href).href;
    guideReturn.textContent = keyGuide
      ? t(name + " sign-in instructions", name + " 登录指南")
      : t("Verify the " + name + " connection", "检查 " + name + " 连接");
    if (freeLookup) guideReturn.parentElement.hidden = false;
  }
  function syncSetupLinks() {
    // Keep typed IDs local. Only forward the original public model while it matches.
    for (const link of document.querySelectorAll("a[data-model-link]")) {
      const url = new URL(link.href);
      if (url.origin !== location.origin) continue;
      if (link.id === "free-snapshot") {
        if (model) url.hash = "filters=" + new URLSearchParams({ q: model, free: "1" });
      } else if (link.dataset?.fixedModel === undefined) {
        const acceptsModel = link.id !== "free-help" || model.endsWith(":free");
        if (acceptsModel && model && currentId === model) url.searchParams.set("model", model);
        else if (model) url.searchParams.delete("model");
      }
      if (exampleLanguage !== "python" && (link === guideReturn || clientGuide || quota || freeLookup || windowsReturn || (keyGuide && (/\/(?:api-key|sdk-offline)\/$/.test(url.pathname) || url.pathname === new URL("../", location.href).pathname)))) {
        url.searchParams.set("lang", exampleLanguage);
      }
      if (windowsReturn && fromQuota && (link === windowsReturn || link.lang || url.pathname === new URL("../", location.href).pathname)) {
        url.searchParams.set("return", "quota");
      }
      if ((keyGuide || freeLookup || windowsReturn || quota) && selected) url.searchParams.set("client", selected);
      if (python === "py -3") url.searchParams.set("python", "py");
      else if (client) url.searchParams.delete("python");
      if (windows) url.searchParams.set("shell", "cmd");
      else if (client || quota) url.searchParams.delete("shell");
      link.href = url.href;
    }
  }
  if (clientGuide || model || windows || keyGuide || freeLookup || windowsReturn || quota || python === "py -3") syncSetupLinks();
  if (model) {
    const entry = document.querySelector("#catalog-entry");
    if (entry) {
      entry.hash = "filters=" + new URLSearchParams({ q: model });
      document.querySelector("#catalog-return").hidden = false;
    }
    if (quota) {
      const snapshot = document.querySelector("#quota-eligibility");
      const status = document.querySelector("#quota-status");
      if (snapshot && status) {
        const { date, ids, vendors = [] } = JSON.parse(snapshot.textContent);
        const position = ids.indexOf(model);
        const vendor = vendors[position];
        // Use the catalog vendor, since API namespaces can span platforms.
        if (entry && vendor && !vendor.includes('"')) {
          const count = vendors.filter(name => name === vendor).length;
          if (count > 1) {
            const siblings = entry.cloneNode(false);
            siblings.removeAttribute("id");
            siblings.hash = "filters=" + new URLSearchParams({ q: 'platform:"' + vendor + '" free API' });
            siblings.textContent = t("All " + count + " quota-eligible " + vendor + " APIs",
              vendor + " 适用共享额度的接口（" + count + "）");
            entry.after(siblings);
          }
        }
        const message = position >= 0
          ? t("Listed for shared quota. Check current eligibility and remaining calls before use.",
              "适用组织共享额度。调用前请核对最新资格和剩余次数。")
          : t("Not listed for shared quota. Check current pricing before use.",
              "未标记为适用共享额度。请先核对最新价格，勿假定调用免费。");
        status.querySelector("strong").textContent = model;
        status.querySelector("small").textContent = date + t(" snapshot", " 快照");
        status.querySelector("span").textContent = message;
        status.hidden = false;
      }
      const command = "npx -y @sandbaseai/cli@latest inspect " + model + " --json";
      originals.set(quota, command);
      quota.textContent = windows ? command.replace(/^npx /, "npx.cmd ") : command;
      document.querySelector("#quota-example").hidden = true;
    }
    const prompt = document.querySelector("#inspection-prompt");
    if (prompt) {
      prompt.textContent = t(
        "Use sandbase_inspect to show the required inputs and current price for " + model + ". Do not run it.",
        "请用 sandbase_inspect 查看 " + model + " 的必填参数与当前价格。不要执行调用。"
      );
      document.querySelector("#return-to-price").hidden = false;
    }
  }

  if (knownClients.has(selected)) {
    const commands = document.querySelectorAll(".quota-guide pre[data-copy] code, .quota-guide code[data-run-check], .search-guide pre[data-copy] code");
    for (const code of commands) {
      if (code.closest?.("#trace-reader")) continue;
      const command = originals.get(code) ?? code.textContent;
      originals.set(code, command + " --client " + selected);
    }
    if (commands.length) renderLaunchers();
  }

  if (quota) {
    const picker = document.querySelector("#quota-picker");
    const snapshot = document.querySelector("#quota-eligibility");
    if (picker && snapshot) {
      const select = picker.querySelector("select");
      const { ids, vendors, ambiguousTools = [] } = JSON.parse(snapshot.textContent);
      const tools = new Map(ids.map(id => [toolFor(id), id]));
      for (const tool of ambiguousTools) tools.delete(tool);
      const filter = picker.querySelector("#quota-filter");
      const matches = picker.querySelector("#quota-matches");
      const recovery = picker.querySelector("#quota-recovery");
      const submit = picker.querySelector("button");
      const placeholder = select.options[0];
      const labels = new Map();
      for (const link of document.querySelectorAll(".quota-platforms a")) {
        const query = new URLSearchParams(link.hash.slice("#filters=".length)).get("q");
        if (query?.endsWith(" free API")) labels.set(query.slice(0, -" free API".length), link.firstChild.textContent.trim());
      }
      // Accept the same platform and allowance wording on either language page.
      const aliases = {
        今日头条: "toutiao", 头条: "toutiao", 皮皮虾: "pipixia", 西瓜视频: "xigua",
        苹果应用商店: "app store", 苹果商店: "app store", 谷歌应用商店: "google play",
        谷歌商店: "google play", 必应地图: "bing maps", 抖音: "douyin", 微博: "weibo",
        知乎: "zhihu", 快手: "kuaishou", 哔哩哔哩: "bilibili", b站: "bilibili",
        油管: "youtube", 推特: "twitter", 豆瓣: "douban"
      };
      function showOptions() {
        const raw = filter.value.trim();
        const ref = raw && inspectionId(raw);
        const query = raw.toLowerCase();
        let words = query.replace(/\bfree\s+(?:data\s+)?apis?\b(?:\s+(?:quota|allowance)\b)?|免费\s*(?:api|接口|额度|配额)(?:额度|配额)?/g, " ");
        for (const [alias, vendor] of Object.entries(aliases)) words = words.replaceAll(alias, " " + vendor + " ");
        const terms = words.replace(/\bcomments?\b|评论/g, " comment ")
          .replaceAll("热搜", " hot-search ").replaceAll("视频", " video ").replaceAll("搜索", " search ")
          .split(/\s+/).filter(Boolean);
        const groups = new Map();
        const exact = tools.get(ref) || ids.find(id => id.toLowerCase() === (ref || raw).toLowerCase());
        // A pasted command or URL must never select an API by partial match.
        const strict = (ref && ref !== raw) || /^(?:sandbase_|https?:|(?:sandbase|npx|py|python3)\b)/i.test(raw);
        ids.forEach((id, i) => {
          if (!validId(id)) return;
          const vendor = vendors[i];
          const label = labels.get(vendor) || vendor;
          const text = (id + " " + vendor + " " + label).toLowerCase().replace("/trending", "/trending hot-search");
          if (exact ? id !== exact : strict || !terms.every(term => text.includes(term))) return;
          if (!groups.has(vendor)) {
            const group = document.createElement("optgroup");
            group.label = label;
            groups.set(vendor, group);
          }
          groups.get(vendor).append(new Option(id, id));
        });
        select.replaceChildren(placeholder, ...[...groups.keys()].sort().map(name => groups.get(name)));
        const count = select.options.length - 1;
        select.value = count === 1 ? select.options[1].value : "";
        if (select.selectedIndex < 0) select.selectedIndex = 0;
        select.disabled = submit.disabled = !count;
        recovery.hidden = count > 0;
        // Keep arbitrary input out of links. Only carry a parsed reference in the fragment.
        recovery.hash = !count && ref ? "filters=" + new URLSearchParams({ q: ref }) : "";
        matches.textContent = !raw ? "" : count ? t(count + " matching APIs", "匹配 " + count + " 个接口")
          : ref ? t("No match on the shared quota list. Check the catalog and current price before calling.",
              "共享额度清单中未找到匹配项。调用前请查阅完整目录，核对实时价格。")
          : strict ? t("Could not read this reference. Paste one API ID or inspect command.",
              "无法识别这段内容。请粘贴单个 API ID 或查价命令。")
          : t("No matches on the shared quota list. Try a shorter name or clear the filter.",
              "共享额度清单中没有匹配项，请缩短名称或清空筛选。");
      }
      filter.oninput = showOptions;
      showOptions();
      if (ids.includes(model)) select.value = model;
      picker.hidden = !ids.length;
      picker.onsubmit = event => {
        event.preventDefault();
        if (!validId(select.value) || !ids.includes(select.value)) return;
        const url = new URL(location.pathname, location.href);
        url.searchParams.set("model", select.value);
        if (knownClients.has(selected)) url.searchParams.set("client", selected);
        if (windows) url.searchParams.set("shell", "cmd");
        if (python === "py -3") url.searchParams.set("python", "py");
        if (exampleLanguage !== "python") url.searchParams.set("lang", exampleLanguage);
        url.hash = "eligibility";
        location.assign(url.href);
      };
    }
    const toggles = document.querySelectorAll(".quota-shell input");
    function syncQuotaShell() {
      const url = new URL(location.href);
      if (windows) url.searchParams.set("shell", "cmd");
      else url.searchParams.delete("shell");
      if (/^https?:$/.test(url.protocol) && url.href !== location.href) history.replaceState(history.state, "", url);
    }
    for (const toggle of toggles) {
      toggle.parentElement.hidden = false;
      toggle.checked = windows;
      toggle.onchange = () => {
        windows = toggle.checked;
        for (const other of toggles) other.checked = windows;
        renderLaunchers();
        for (const block of document.querySelectorAll(".quota-guide pre[data-copy]")) {
          block.nextElementSibling.textContent = block.dataset.copy;
        }
        syncQuotaShell();
        syncSetupLinks();
      };
    }
    if (toggles.length) window.addEventListener("popstate", syncQuotaShell);
  }

  function trackClientPreview(panel, fallback, sync) {
    if (!panel) return;
    // Rebuilding the launcher can recreate an already open preview.
    let previous = panel.open;
    panel.ontoggle = () => {
      if (panel.isConnected === false || previous === panel.open) return;
      previous = panel.open;
      if (panel.open === (location.hash === "#client-preview")) return;
      const url = new URL(location.href);
      if (!/^https?:$/.test(url.protocol)) return;
      url.hash = panel.open ? "#client-preview" : fallback;
      history.replaceState(history.state, "", url);
      sync();
    };
  }

  const alternate = !client && document.querySelector("header a[lang]");
  if (alternate) {
    if (windows) {
      const url = new URL(alternate.href);
      url.searchParams.set("shell", "cmd");
      alternate.href = url.href;
    }
    function syncSection() {
      const section = document.getElementById(location.hash.slice(1));
      if (section?.id === "model-provider" || section?.id === "client-preview") section.open = true;
      alternate.hash = section?.matches("h2, h3, details#trace-reader, details#model-provider, details#client-preview") ? location.hash : "";
    }
    trackClientPreview(document.querySelector("#client-preview"), "#compatibility", syncSection);
    window.addEventListener("hashchange", syncSection);
    syncSection();
  }

  function renderCommand(block, text) {
    const parts = text.split(/( +)/);
    block.replaceChildren(...parts.map(part => {
      if (!part.startsWith("--")) return part;
      const flag = document.createElement("span");
      flag.className = "command-flag";
      flag.textContent = part;
      return flag;
    }));
  }

  const preference = "sandbase.inspect.npx";
  const temporary = (windows ? "npx.cmd" : "npx") + " -y @sandbaseai/cli@latest";
  // Keep the address bar shareable even when the recipient has no session storage.
  function setRunnerParam(url, enabled) {
    if (enabled) url.searchParams.set("runner", "npx");
    else url.searchParams.delete("runner");
  }
  let syncRunnerLinks;
  function bindRunner(toggle, render) {
    function refresh() {
      // A copied link may open outside this tab's session storage.
      for (const link of document.querySelectorAll("a[data-model-link]")) {
        const url = new URL(link.href);
        if (url.origin !== location.origin) continue;
        const home = clientGuide && url.pathname === new URL("../../", location.href).pathname &&
          knownClients.has(url.searchParams.get("client"));
        if (!link.dataset?.guide && !(clientGuide && link.lang) && !home) continue;
        setRunnerParam(url, toggle.checked);
        link.href = url.href;
      }
      render();
      if (clientGuide && /^https?:$/.test(location.protocol)) {
        const url = new URL(location.href);
        setRunnerParam(url, toggle.checked);
        if (url.href !== location.href) history.replaceState(history.state, "", url);
      }
      syncRunnerLinks?.();
    }

    function restore() {
      try { toggle.checked = sessionStorage.getItem(preference) === "1"; }
      catch { toggle.checked = false; }
      refresh();
    }
    toggle.onchange = () => {
      try {
        if (toggle.checked) sessionStorage.setItem(preference, "1");
        else sessionStorage.removeItem(preference);
      } catch { /* Keep the switch usable without storage. */ }
      refresh();
    };
    // Pricing links from the SDK catalog do not require a client selection.
    const clients = params.getAll("client");
    const validSetup = client && (!clients.length || (clients.length === 1 && knownClients.has(clients[0])));
    if ((validSetup || clientGuide) &&
        params.getAll("runner").length === 1 && params.get("runner") === "npx") {
      toggle.checked = true;
      toggle.onchange();
    } else {
      restore();
    }
    window.addEventListener("pageshow", event => {
      if (event.persisted) restore();
    });
  }

  if (!client) {
    const commands = [];
    const example = document.querySelector("#example-check");
    if (example && ids.length && !model) {
      example.hidden = true;
      document.querySelector("#example-error").hidden = false;
      document.querySelector("#example-manual").hidden = true;
      document.querySelector("#example-id").parentElement.hidden = true;
    } else if (example) {
      const id = model || "exa/search";
      const language = document.querySelector("#example-language");
      const powershell = document.querySelector("#example-windows");
      const code = example.querySelector("pre code");
      document.querySelector("#example-id").textContent = id;
      document.querySelector("#example-options").hidden = false;
      document.querySelector("#example-powershell").hidden = true;
      const catalog = document.querySelector("#example-catalog");
      language.value = exampleLanguage;
      const source = document.querySelector("#example-source");
      if (source && model) {
        source.hidden = true;
        source.removeAttribute("href");
        const status = document.querySelector("#example-status");
        const scriptUrl = document.currentScript?.src;
        const retry = document.querySelector("#example-retry");
        const button = retry?.querySelector("button");
        function unavailable() {
          if (button) {
            retry.hidden = false;
            button.disabled = false;
          }
          if (status) status.textContent = t(
            "Couldn’t verify the example link. You can still check the ID locally below.",
            "暂时无法验证示例链接。仍可用下方命令在本地检查这个 ID。"
          );
        }
        async function checkLink(requested = false) {
          if (button?.disabled) return;
          if (button) button.disabled = true;
          if (status) status.textContent = t("Checking the example link…", "正在检查示例链接…");
          let snapshot;
          try { snapshot = await loadExamples(scriptUrl, requested); }
          catch { return unavailable(); }
          if (!snapshot) return unavailable();
          const { records, upcoming } = snapshot;
          const restoreFocus = document.activeElement === button || document.activeElement === document.body;
          if (retry) retry.hidden = true;
          if (status) status.textContent = "";
          if (records.get(id)) {
            source.href = exampleUrl(id);
            source.hidden = false;
            if (requested && restoreFocus) source.focus();
            return;
          }
          const filters = relatedFilters(id, upcoming.get(id), records);
          if (filters) {
            const prefix = id.split("/")[0] + "/";
            const related = new URL(catalog.href);
            related.hash = filters;
            catalog.href = related.href;
            catalog.textContent = t("Browse other " + prefix + " examples", "查看 " + prefix + " 下的其他示例");
          }
          const warning = document.querySelector("#example-error");
          warning.textContent = records.has(id)
            ? t("Coming soon. Choose an available example in the catalog.", "该模型尚未上线，请在目录中选择已有调用示例的模型。")
            : t("ID not found in this snapshot. Check the ID or choose another example.", "当前目录快照中找不到这个 ID，请核对 ID 或选择其他示例。");
          warning.hidden = false;
          example.hidden = true;
          document.querySelector("#example-manual").hidden = true;
          const result = document.querySelector("#example-result");
          if (result) result.href = catalog.href;
        }
        if (button) button.onclick = () => checkLink(true);
        checkLink();
      }
      powershell.checked = python === "py -3";
      function refreshExample(syncAddress = false) {
        const flag = language.value === "python" ? "" : " --language " + language.value;
        code.textContent = (powershell.checked ? "py -3" : "python3") +
          " -I examples/python/check_example.py " + id + flag;
        const button = code.parentElement.nextElementSibling;
        if (button) button.textContent = code.parentElement.dataset.copy;
        const choices = new URLSearchParams();
        if (language.value !== "python") choices.set("lang", language.value);
        if (powershell.checked) choices.set("python", "py");
        if (windows) choices.set("shell", "cmd");
        if (selected) choices.set("client", selected);
        const directory = new URL(catalog.href);
        directory.search = choices.toString();
        catalog.href = directory.href;
        const result = document.querySelector("#example-result");
        if (result) {
          directory.hash = model ? "filters=" + new URLSearchParams({ q: model }) : "sdk";
          result.href = directory.href;
        }
        if (model) choices.set("model", model);
        const home = document.querySelector("#example-home");
        if (home) home.search = choices.toString();
        for (const auth of document.querySelectorAll("a[data-example-auth]")) {
          const target = new URL(auth.href);
          target.search = choices.toString();
          auth.href = target.href;
        }
        const link = new URL(alternate.href);
        link.search = choices.toString();
        alternate.href = link.href;
        if (syncAddress && /^https?:$/.test(location.protocol)) {
          const url = new URL(location.href);
          url.search = link.search;
          url.hash = "examples";
          history.replaceState(history.state, "", url);
          alternate.hash = url.hash;
        }
      }
      language.onchange = powershell.onchange = () => refreshExample(true);
      refreshExample();
    }
    const launcher = document.querySelector("[data-python-commands]");
    function setLauncher(windows) {
      for (const { toggle, code, original, button, label } of commands) {
        toggle.checked = windows;
        code.textContent = windows ? original.replace(/^python3 /, "py -3 ") : original;
        button.textContent = label;
      }
      const links = [alternate, document.getElementById("free-catalog")];
      if (freeLookup) links.push(...document.querySelectorAll('header a[data-fixed-model], main a[data-model-link], main a[href*="#inspect"]'));
      for (const link of links) {
        if (!link) continue;
        const url = new URL(link.href);
        if (windows) url.searchParams.set("python", "py");
        else url.searchParams.delete("python");
        link.href = url.href;
      }
    }
    for (const block of document.querySelectorAll("[data-copy]")) {
      const button = addCopy(block, block.dataset.copy);
      const version = block.classList?.contains("install-commands") && block.querySelector("code.version-check");
      if (version) {
        const check = addCopy(version, t("Copy version check only", "仅复制版本检查"), button);
        const actions = document.createElement("div");
        actions.className = "install-actions";
        block.after(actions);
        actions.append(button, check);
        const toggle = document.querySelector("#guide-npx");
        if (toggle) {
          const original = [...block.childNodes];
          const snippets = [...document.querySelectorAll(".client-guide main code")]
            .filter(code => /^sandbase(?:\.cmd)? /.test(code.textContent))
            .map(code => [code, code.textContent]);
          bindRunner(toggle, () => {
            // A pending write can finish after switching away and back to the same text.
            copyRevision++;
            clearCopyFeedback?.();
            for (const [code, text] of snippets) {
              renderCommand(code, toggle.checked ? text.replace(/^sandbase(?:\.cmd)? /, temporary + " ") : text);
            }
            if (toggle.checked) block.replaceChildren(version);
            else block.replaceChildren(...original);
            button.hidden = toggle.checked;
          });
          toggle.parentElement.hidden = false;
        }
      }
      if (!launcher) continue;
      const code = block.querySelector("code");
      if (!code?.textContent.startsWith("python3 ")) continue;
      const label = document.createElement("label");
      label.className = "launcher";
      const toggle = document.createElement("input");
      toggle.type = "checkbox";
      toggle.autocomplete = "off";
      toggle.onchange = () => {
        setLauncher(toggle.checked);
        // Reuse the language link's validated choices without changing the current section.
        if (alternate && /^https?:$/.test(location.protocol)) {
          const url = new URL(location.href);
          url.search = new URL(alternate.href).search;
          history.replaceState(history.state, "", url);
        }
      };
      label.append(toggle, t("Use py -3 for all commands (Windows)", "全部命令使用 py -3（Windows）"));
      block.before(label);
      commands.push({ toggle, code, original: code.textContent, button, label: block.dataset.copy });
    }
    if (commands.length) {
      document.getElementById("launcher-help").hidden = true;
      setLauncher(python === "py -3");
    }
    return;
  }

  const npx = document.querySelector("#inspect-npx");
  const runner = () => npx?.checked
    ? (windows ? "npx.cmd" : "npx") + " -y @sandbaseai/cli@latest"
    : (windows ? "sandbase.cmd" : "sandbase");
  const connectRunner = document.querySelector("#connect-npx");
  let renderedClient;
  let refreshInspection;
  const clientFlag = () => knownClients.has(client.value) ? " --client " + client.value : "";
  function update() {
    if (renderedClient !== client.value) refreshInspection?.();
    renderedClient = client.value;
    const previewOpen = document.querySelector("#client-preview")?.open;
    steps.replaceChildren();
    const option = client.selectedOptions[0];
    const id = option?.value || "";
    if (!id && !client.value && new URLSearchParams(location.search).has("client")) {
      const note = document.createElement("p");
      note.textContent = t("This link has an unknown or repeated client. Choose an app to continue.", "链接中的客户端无效或重复，请重新选择应用。");
      steps.append(note);
      return;
    }
    if (id ? !knownClients.has(id) : client.value) return;
    const preview = document.createElement("details");
    preview.id = "client-preview";
    preview.className = "compat";
    preview.open = Boolean(previewOpen);
    trackClientPreview(preview, "#connect", syncLanguageLinks);
    const summary = document.createElement("summary");
    summary.textContent = id
      ? t("Preview setup without signing in", "预览接入步骤（无需登录）")
      : t("Which clients can I set up automatically?", "哪些客户端可以自动接入？");
    const note = document.createElement("p");
    note.textContent = !id
      ? t("Run this in your terminal with CLI v0.3.52+ to list candidates. SandBase runs client detection commands without signing in, installing Skills or writing configuration.",
          "在终端运行以下命令，查看可自动接入的客户端（CLI v0.3.52 起支持）。SandBase 会运行客户端检测命令，不登录、不安装 Skill，也不写入配置。")
      : npx?.checked
      ? t("This preview leaves client settings unchanged. The first run may download the CLI.",
          "预览不会修改客户端配置。首次运行可能下载 CLI。")
      : t("CLI v0.3.30+ previews setup without changing client settings. If you only see Usage, switch to npx below.",
          "CLI v0.3.30 起支持预览，不会修改客户端配置。若只看到 Usage 提示，请在下方切换到 npx。");
    const readOnly = document.createElement("pre");
    readOnly.className = "command";
    readOnly.textContent = runner() + (id ? " catalog --client " + id : " connect --dry-run");
    preview.append(summary, note, readOnly);
    steps.append(preview);
    addCopy(readOnly, t("Copy preview command", "复制预览命令"));
    if (connectRunner && npx && !npx.checked) {
      const useNpx = document.createElement("button");
      useNpx.type = "button";
      useNpx.className = "preview-npx";
      useNpx.textContent = t("Use npx for commands in this tab (Node.js 20+)", "本标签页的命令改用 npx（Node.js 20+）");
      useNpx.onclick = () => {
        connectRunner.click();
        // Changing the runner rebuilds the preview, including the focused button.
        document.querySelector("#client-preview .command-wrap button")?.focus();
      };
      preview.append(useNpx);
    }

    if (!id) return;
    const hints = {
      adapter: t("Complete any browser sign-in, then restart the client.", "按提示完成浏览器登录，再重启客户端。"),
      prompt: t("Paste the generated prompt into your client.", "将生成的提示词粘贴到客户端。"),
      desktop_import: t("Follow the desktop import instructions, then restart the app.", "按提示手动导入配置，再重启桌面应用。"),
      remote_workspace: t("Set up MCP in an eligible ChatGPT workspace. Verify the tools in ChatGPT.", "请在支持 MCP 的 ChatGPT 工作区手动配置，并在 ChatGPT 中确认工具可用。"),
      rovo: t("Use SandBase CLI v0.3.28+. Sign in and restart Rovo CLI.", "请使用 SandBase CLI v0.3.28 或更高版本。登录后重启 Rovo CLI。"),
      warp: t("Use /agent-add-mcp in Warp and follow the instructions.", "在 Warp 中使用 /agent-add-mcp 并按提示操作。"),
      "iflow-cli": t("For existing installations only. The vendor discontinued iFlow CLI.", "仅适用于已有安装，厂商已停止维护 iFlow CLI。")
    };
    const hint = document.createElement("p");
    hint.textContent = hints[id] || hints[option.dataset.delivery];
    steps.append(hint);
    const config = document.getElementById?.("config-" + id);
    if (config) {
      const preview = config.cloneNode(true);
      preview.removeAttribute("id");
      steps.append(preview);
    }
    const commands = document.createElement("div");
    commands.className = "client-commands";
    function command(action, label) {
      const group = document.createElement("div");
      if (action === "doctor") {
        group.id = "verify";
        group.tabIndex = -1;
      }
      const heading = document.createElement("h3");
      heading.textContent = action === "connect" ? t("Connect", "连接客户端") : t("Check connection", "检查连接");
      commands.append(group);
      const pre = document.createElement("pre");
      pre.className = "command";
      const argument = document.createElement("span");
      argument.className = "client-argument";
      argument.textContent = "--client " + id;
      pre.append(runner() + " " + action + " ", argument);
      group.append(heading, pre);
      addCopy(pre, label);
    }
    command("connect", t("Copy setup command", "复制连接命令"));
    if (option.dataset.delivery === "adapter") {
      command("doctor", t("Copy diagnostics command", "复制诊断命令"));
    }
    steps.append(commands);
    const guide = document.querySelector('a[data-guide="' + id + '"]');
    if (guide) {
      const link = guide.cloneNode(false);
      link.textContent = t("Setup and troubleshooting for ", "安装与排错 · ") + guide.textContent;
      link.className = "client-help";
      steps.append(link);
    }
    if (currentId || quotaReturn()) {
      const back = document.createElement("p");
      const link = document.createElement("a");
      link.className = "setup-return";
      returnAction(link);
      back.append(link);
      steps.append(back);
    }
  }

  addCopy(document.querySelector("#install pre"), t("Copy installation and version check", "复制安装和版本检查命令"));
  for (const block of document.querySelectorAll("#resume pre[data-copy], #compat pre[data-copy], #upgrade pre[data-copy]")) {
    addCopy(block, block.dataset.copy);
  }
  const publicNpm = document.querySelector("#archive-npm");
  const archiveCode = document.querySelector("#archive-install code");
  if (publicNpm && archiveCode) {
    const original = archiveCode.textContent;
    publicNpm.parentElement.hidden = false;
    publicNpm.onchange = () => {
      const copy = document.querySelector("#archive-install + button");
      if (copy?.dataset.feedback) {
        delete copy.dataset.feedback;
        copy.nextElementSibling.textContent = "";
      }
      archiveCode.textContent = publicNpm.checked
        ? original.replace("\nnpm install --prefix", "\nnpm install --registry=https://registry.npmjs.org --prefix")
        : original;
    };
    publicNpm.onchange();
  }
  // Parse public links as text only. Never follow a URL or run a pasted command.
  function validModelFields(fields) {
    for (const [key, item] of fields) {
      if (!["model", "lang", "python", "client", "shell"].includes(key) || fields.getAll(key).length !== 1 ||
          (key === "lang" && !["python", "js", "go"].includes(item)) ||
          (key === "python" && item !== "py") || (key === "shell" && item !== "cmd") ||
          (key === "client" && !knownClients.has(item))) return false;
    }
    return true;
  }

  function exampleInput(value) {
    const command = /^(python3|py -3) -I examples\/python\/check_example\.py (\S+)(?: --language (python|js|go))?$/.exec(value);
    if (command && validReference(command[2])) {
      return { id: command[2], lang: command[3] || "python", py: command[1] === "py -3" };
    }
    if (!/^https:\/\/sandbaseai\.github\.io\/cli\/(?:zh\/)?sdk-offline\/\?[^\s\\]+$/.test(value)) return;
    const { hash, searchParams: fields } = new URL(value);
    if (hash && hash !== "#examples") return;
    if (!validModelFields(fields)) return;
    const id = fields.get("model");
    if (id && validId(id)) return { id, lang: fields.get("lang") || "python", py: fields.has("python") };
  }

  function inspectionId(value) {
    if (/^(?:sandbase|npx|python3|py)\b/.test(value)) value = value.replace(/[ \t][\\`^]\r?\n[ \t]*/g, " ");
    const recordPath = value.replaceAll("\\", "/").replace(/^\.\//, "");
    if (/^(?:docs\/models\/[^\s?#\\]+\.md|catalog\/models\/[^\s?#\\]+\.json)$/.test(recordPath)) {
      value = "https://github.com/sandbaseai/sandbase/blob/main/" + recordPath;
    }
    if (validReference(value)) return value;
    const example = exampleInput(value);
    if (example) return example.id;
    // Accept one quoted reference copied from Markdown, JSON or localized prose.
    if (['``', '""', "''", "“”", "‘’", "「」"].includes(value[0] + value.at(-1))) {
      const inner = value.slice(1, -1);
      return validReference(inner) ? inner : "";
    }
    const offline = /^(?:python3|py -3) examples\/python\/import_catalog\.py --show ([^\s]+)(?: --field [a-zA-Z0-9_][a-zA-Z0-9_-]*)?(?: --json)?$/.exec(value);
    if (offline) return validReference(offline[1]) ? offline[1] : "";
    const cli = /^(?:sandbase(?:\.cmd)?|npx(?:\.cmd)? (?:--registry=https:\/\/registry\.npmjs\.org )?-y @sandbaseai\/cli@latest)[ \t]+([^\r\n]+)$/.exec(value)?.[1];
    const agent = /^llm[ \t]+--model[ \t]+([^\s]+)$/.exec(cli || "") ||
      /^llm[ \t]+[a-z0-9-]+[ \t]+--model[ \t]+([^\s]+)[ \t]+--dry-run$/.exec(cli || "");
    if (agent) return validReference(agent[1]) ? agent[1] : "";
    const inspect = /^inspect([ \t].+)$/.exec(cli || "");
    // A client selects credentials in the CLI, never a different catalog ID.
    const args = inspect?.[1].replace(/[ \t]--client(?:=|[ \t]+)[a-z0-9][a-z0-9-]{0,47}(?=[ \t]|$)/, "").trimEnd();
    const command = args && /^[ \t]+(?:(?:--json|-j)[ \t]+)?(?:--name(?:[ \t]+|=)|-n[ \t]*)?(["']?)([^\s"']+)\1(?:[ \t]+(?:--json|-j))?$/.exec(args);
    if (command) return validReference(command[2]) ? command[2] : "";
    const store = /^https:\/\/www\.sandbase\.ai\/(model|models|apis)\/([^\s?#\\]+?)\/?(?:#[^\s]*)?$/.exec(value);
    if (store) {
      let id;
      try { id = decodeURIComponent(store[2]); } catch { return ""; }
      // Only the confirmed DeepSeek store slugs use -free for the :free ID.
      if (store[1] === "models" && /^deepseek\/deepseek-v4\.1-flash(?:-1214)?-free$/.test(id)) {
        id = id.slice(0, -5) + ":free";
      }
      return validId(id) ? id : "";
    }
    const doc = /^https:\/\/(?:github\.com\/sandbaseai\/sandbase\/blob\/|raw\.githubusercontent\.com\/sandbaseai\/sandbase\/(?:refs\/heads\/)?)(?:main|[0-9a-fA-F]{40})\/(?:docs\/models\/([^\s?#\\]+)\.md|catalog\/models\/([^\s?#\\]+)\.json)(?:\?plain=1)?(?:#[^\s]*)?$/.exec(value);
    if (doc) {
      try {
        const id = decodeURIComponent(doc[1] ?? doc[2]).replace(/~([\dA-F]{2})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
        return validId(id) ? id : "";
      } catch { return ""; }
    }
    if (!/^https:\/\/sandbaseai\.github\.io\//.test(value) ||
        /[\s\\]/.test(value) || /\/(?:\.|%2e){1,2}(?:\/|$)/i.test(value)) return "";
    const url = new URL(value);
    let id;
    if (/^\/cli\/(?:zh\/)?catalog\/$/.test(url.pathname) && url.hash.startsWith("#filters=")) {
      const filters = new URLSearchParams(url.hash.slice(9));
      if (filters.getAll("q").length !== 1 || [...filters.keys()].some(key => key !== "q")) return "";
      const query = filters.get("q");
      return validReference(query) ? query : "";
    } else if (/^\/cli\/(?:zh\/)?free-models\/$/.test(url.pathname)) {
      const fields = url.searchParams;
      if (!["", "#http-401", "#http-402", "#http-429", "#http-503", "#trace-reader", "#reply"].includes(url.hash) ||
          !validModelFields(fields)) return "";
      id = fields.get("model");
      if (!id?.endsWith(":free")) return "";
    } else if (/^\/cli\/(?:zh\/)?api-quota\/$/.test(url.pathname)) {
      if (!["", "#main", "#inspect", "#eligibility", "#remaining", "#exhausted", "#http-503", "#trace-reader", "#examples", "#chat"].includes(url.hash) ||
          !validModelFields(url.searchParams)) return "";
      id = url.searchParams.get("model");
    } else if (/^\/cli\/(?:zh\/)?(?:text-cost\/)?$/.test(url.pathname)) {
      if (new URLSearchParams(url.hash.slice(1)).has("compare") || url.searchParams.getAll("model").length !== 1) return "";
      id = url.searchParams.get("model");
      if (url.hash === "#preview" && (!/^\/cli\/(?:zh\/)?$/.test(url.pathname) || id !== "exa/search")) return "";
    }
    return id && validId(id) ? id : "";
  }

  let pastedCounts, pastedExample;
  let examples, pendingListings;
  let toolOwners;
  function publicId() {
    if (!examples || !currentId || currentId.includes("/")) return currentId;
    // Match catalog.js, including collisions with upcoming tools.
    if (!toolOwners) {
      toolOwners = new Map();
      for (const name of examples.keys()) {
        const tool = toolFor(name);
        toolOwners.set(tool, toolOwners.has(tool) ? null : name);
      }
    }
    // Resolve identity independently of callability so planned IDs retain their status.
    return toolOwners.get(currentId) || "";
  }
  const editor = document.querySelector("#model-editor");
  if (editor) {
    const field = document.querySelector("#model-id");
    const error = document.querySelector("#model-error");
    const catalog = document.querySelector("#inspect-catalog");
    const browse = catalog.textContent;
    const source = document.querySelector("#inspect-source");
    const scriptUrl = document.currentScript?.src;
    const unavailable = document.querySelector("#inspect-unavailable");
    const retry = document.querySelector("#inspect-retry");
    let started = false;
    let failed = false;
    if (retry) retry.onclick = () => syncSource(true);
    async function syncSource(manual = false) {
      if (!source) return;
      const id = publicId();
      source.hidden = !examples?.get(id);
      if (source.hidden) source.removeAttribute("href");
      else source.href = exampleUrl(id);
      if (unavailable) unavailable.hidden = !currentId || !failed;
      if (!currentId || (started && !(manual && failed))) return;
      started = true;
      failed = false;
      if (retry) retry.disabled = true;
      const snapshot = await loadExamples(scriptUrl, manual).catch(() => null);
      if (retry) retry.disabled = false;
      failed = !snapshot;
      if (unavailable) unavailable.hidden = !currentId || !failed;
      if (!snapshot) return;
      examples = snapshot.records;
      pendingListings = snapshot.upcoming;
      syncSource();
      if (currentId && !currentId.includes("/")) syncLanguageLinks();
      else syncInspectionHelp();
    }
    const installReturn = document.querySelector("#install-return");
    const offline = id => python + " examples/python/import_catalog.py --show " + id + " --json";
    const commands = [
      ["#model-command", id => runner() + " inspect " + id + clientFlag(), t("Copy inspection command", "复制查价命令")],
      ["#offline-command", offline, t("Copy offline command", "复制离线命令")],
      ["#exa-offline", () => offline("sandbase_exa_search"), t("Copy offline Exa command", "复制 Exa 离线命令"), true],
      ["#inspect-example", () => `${runner()} discover -q "exa search" -t api -l 3${clientFlag()}\n${runner()} inspect exa/search${clientFlag()}`,
        t("Copy discovery and inspection commands", "复制查找和检查命令"), true]
    ].map(([selector, format, label, fixed]) => {
      const block = document.querySelector(selector);
      return block && { block, format, fixed, button: addCopy(block, label) };
    }).filter(Boolean);
    function renderId() {
      const value = field.value.trim();
      const id = inspectionId(value);
      const valid = !!id;
      const changedLink = model && (id === model) !== (currentId === model);
      const changedAvailability = valid !== !!currentId;
      currentId = id;
      syncSource();
      if (installReturn) installReturn.hidden = !valid && !quotaReturn();
      const previewLink = document.querySelector("#exa-preview");
      if (previewLink) previewLink.hidden = id !== "exa/search" && id !== "sandbase_exa_search";
      if (changedLink) syncSetupLinks();
      if (changedLink || changedAvailability) update();
      const invalid = !valid && !!value;
      field.setAttribute("aria-invalid", String(invalid));
      error.textContent = "";
      if (invalid) {
        error.textContent = /^https?:\/\//i.test(value)
          ? t("Can't read this link. Paste the full model or API ID instead, including any :free suffix.",
            "无法识别此链接。请直接粘贴完整模型或 API ID，保留 :free 等后缀。")
          : t("Use vendor/model, an MCP tool name or a link to one model.",
            "请输入 vendor/model 格式的 ID、MCP 工具名或单个模型的链接。");
      }
      // Keep edits in the fragment, out of the request URL and referrer.
      catalog.hash = valid ? "filters=" + new URLSearchParams({ q: id }) : "";
      catalog.textContent = valid ? t("View this ID in the catalog", "在目录中查看此 ID") : browse;
      renderCommands();
    }
    function renderCommands() {
      const valid = Boolean(currentId);
      for (const command of commands) {
        const { block, format, button, fixed } = command;
        const text = format(currentId || "MODEL_ID");
        if (fixed && command.previous === text) continue;
        command.previous = text;
        // Keep options intact at line breaks without changing clipboard text.
        renderCommand(block, text);
        button.hidden = !fixed && !valid;
        delete button.dataset.feedback;
        button.nextElementSibling.textContent = "";
      }
    }
    function editId(value) {
      pastedExample = exampleInput(value);
      renderId();
      // A paste replaces the displayed URL with its ID. Retain only the count
      // parameters for validation until the next edit, including duplicates.
      pastedCounts = null;
      if (currentId && value.startsWith("https://sandbaseai.github.io/")) {
        pastedCounts = new URLSearchParams();
        for (const [key, count] of new URL(value).searchParams) {
          if (countKeys.includes(key)) pastedCounts.append(key, count);
        }
      }
      syncLanguageLinks();
    }
    field.addEventListener("paste", event => {
      const value = event.clipboardData?.getData("text/plain").trim();
      if (!value) return;
      const id = inspectionId(value);
      if (!id) return;
      event.preventDefault();
      field.value = id;
      editId(value);
    });
    if (npx) {
      bindRunner(npx, () => {
        if (connectRunner) {
          connectRunner.checked = npx.checked;
          update();
        }
        document.querySelector("#inspect-install").hidden = npx.checked;
        document.querySelector("#inspect-temporary").hidden = !npx.checked;
        if (!editor.hidden) renderId();
      });
      if (connectRunner) {
        connectRunner.onchange = () => {
          npx.checked = connectRunner.checked;
          npx.onchange();
        };
        document.querySelector("#connect-choice").hidden = false;
      }
      document.querySelector("#npx-choice").hidden = false;
    }
    const shellChoices = document.querySelectorAll(".shell-choice input:not(#archive-npm)");
    for (const toggle of shellChoices) {
      toggle.checked = windows;
      toggle.parentElement.hidden = false;
      toggle.onchange = () => {
        windows = toggle.checked;
        for (const other of shellChoices) other.checked = windows;
        renderLaunchers();
        syncSetupLinks();
        update();
        renderId();
        syncLanguageLinks();
      };
    }
    const launcher = document.querySelector("#python-windows");
    if (launcher) {
      launcher.checked = python === "py -3";
      launcher.onchange = () => {
        python = launcher.checked ? "py -3" : "python3";
        if (pastedExample) pastedExample.py = launcher.checked;
        renderId();
        syncSetupLinks();
        syncLanguageLinks();
      };
      document.querySelector("#python-choice").hidden = false;
    }
    refreshInspection = renderCommands;
    field.value = model;
    field.addEventListener("input", () => editId(field.value.trim()));
    renderId();
    document.querySelector("#model-placeholder").hidden = true;
    editor.hidden = false;
  }
  const input = document.querySelector("#query-input");
  if (input) {
    const output = document.querySelector("#query-json");
    const error = document.querySelector("#query-error");
    const reset = document.querySelector("#query-reset");
    const format = document.querySelector("#query-format");
    const label = t("Copy input JSON", "复制输入 JSON");
    const copy = addCopy(output, label);
    function preview() {
      const empty = !input.value.trim();
      if (reset) reset.disabled = input.value === input.defaultValue;
      input.setAttribute("aria-invalid", String(empty));
      error.textContent = empty ? t("Enter a query to preview JSON.", "请输入搜索内容以预览 JSON。") : "";
      output.hidden = copy.hidden = empty;
      delete copy.dataset.feedback;
      copy.nextElementSibling.textContent = "";
      const http = format?.value === "http";
      copy.title = http ? t("Copy HTTP request body", "复制 HTTP 请求体") : label;
      copy.setAttribute("aria-label", copy.title);
      const params = { query: input.value };
      output.textContent = empty ? "" : JSON.stringify(http ? { model: "exa/search", ...params } : params, null, 2);
    }
    input.addEventListener("input", preview);
    if (format) format.onchange = preview;
    if (reset) reset.onclick = () => {
      input.value = input.defaultValue;
      preview();
      input.select();
    };
    document.querySelector("#query-editor").hidden = false;
    preview();
  }
  client.disabled = false;
  const installHelp = document.querySelector("#install-help");
  const helpTargets = new Set(["#resume", "#verify-archive", "#upgrade", "#compat", "#windows-help"]);
  const recovery = document.querySelector("#resume");
  const archive = document.querySelector('#resume input[value="1"]');
  const registry = document.querySelector('#resume input[value="0"]');
  const sections = new Set(["#install-help", "#windows-help", "#verify-archive", "#main", "#workflow", "#install", "#upgrade", "#compat", "#connect", "#client-preview", "#verify", "#resume", "#inspect", "#preview", "#tools"]);
  const languageLinks = [...document.querySelectorAll('a[lang][href="zh/"], a[lang][href="../"]')]
    .map(link => ({ link, base: link.href }));

  const routes = model && document.querySelector("#api-routes");
  const apiRoutes = routes && JSON.parse(routes.textContent);
  const textRoutes = document.querySelector("#text-routes");
  const pricedIds = textRoutes ? JSON.parse(textRoutes.textContent) : [];
  const canEstimate = pricedIds.includes(model);
  const dataApi = apiRoutes && (apiRoutes.namespaces.includes(model.split("/")[0]) || apiRoutes.ids.includes(model));

  const countKeys = ["input", "output"];
  function carryEstimate(url, source = canEstimate ? params : null) {
    if (!source || !countKeys.some(key => source.has(key))) return;
    for (const key of countKeys) {
      const value = source.get(key);
      const valid = source.getAll(key).length === 1 && /^[0-9]{1,9}$/.test(value) &&
        Number(value) >= (key === "input" ? 1 : 0) && Number(value) <= 100000000;
      // A blank field triggers the calculator's incomplete-link warning.
      url.searchParams.set(key, valid ? value : "");
    }
  }

  // Capture the static links before their query strings change.
  const catalogLinks = document.querySelectorAll('a[href="catalog/"], #inspect-catalog');
  function inspectionChoices() {
    const choices = new URLSearchParams();
    if (client.value) choices.set("client", client.value);
    if (windows) choices.set("shell", "cmd");
    if (python === "py -3") choices.set("python", "py");
    return choices;
  }

  function syncInspectionHelp(choices = inspectionChoices()) {
    // Only exact public matches may leave the editor as links after an edit.
    const id = publicId();
    const original = model && id === model;
    const known = original || examples?.get(id);
    const availability = document.querySelector("#model-availability");
    const related = document.querySelector("#related-listings");
    if (availability && related) {
      availability.hidden = !pendingListings?.has(id);
      const filters = relatedFilters(id, pendingListings?.get(id), examples);
      related.hidden = !filters;
      if (filters) {
        const target = new URL("catalog/", location.href);
        target.search = choices.toString();
        if (exampleLanguage !== "python") target.searchParams.set("lang", exampleLanguage);
        target.hash = filters;
        related.href = target.href;
      } else related.removeAttribute("href");
    }
    for (const [selector, path] of [["#key-help", "api-key/#format"], ["#offline-help", "sdk-offline/"]]) {
      const help = document.querySelector(selector);
      if (!help) continue;
      const url = new URL(path, location.href);
      url.search = choices.toString();
      // Pasted settings apply only to this example, never to the active client.
      const example = known && pastedExample?.id === currentId ? pastedExample : null;
      const language = example?.lang || exampleLanguage;
      if (language !== "python") url.searchParams.set("lang", language);
      if (example?.py) url.searchParams.set("python", "py");
      else if (example) url.searchParams.delete("python");
      // The offline checker needs a published example, not a tool alias or planned listing.
      const offline = selector === "#offline-help";
      if (known && (!offline || !examples || examples.get(id))) {
        url.searchParams.set("model", id);
        if (offline) url.hash = "examples";
      }
      help.href = url.href;
    }
    for (const [selector, path, matches] of [
      ["#inspect-quota", "api-quota/", original ? dataApi : examples?.get(id) === "api"],
      ["#inspect-free", "free-models/#http-402", id.endsWith(":free")]
    ]) {
      const link = document.querySelector(selector);
      if (!link) continue;
      link.hidden = !(known && matches);
      if (link.hidden) {
        link.removeAttribute("href");
        continue;
      }
      const target = new URL(path, location.href);
      target.search = choices.toString();
      if (exampleLanguage !== "python") target.searchParams.set("lang", exampleLanguage);
      target.searchParams.set("model", id);
      link.href = target.href;
    }
  }

  let previewActive = false;
  function syncLanguageLinks(url = new URL(location.href)) {
    syncSearchLinks();
    // Back and Forward can restore a fragment from before a launcher change.
    // Keep reloads consistent with the commands still displayed in this document.
    for (const [key, value, enabled] of [["shell", "cmd", windows], ["python", "py", python === "py -3"]]) {
      const values = url.searchParams.getAll(key);
      if (enabled && (values.length !== 1 || values[0] !== value)) url.searchParams.set(key, value);
      else if (!enabled && values.includes(value)) url.searchParams.delete(key);
    }
    setRunnerParam(url, npx?.checked && (client.value || !url.searchParams.has("client")));
    // Carry only known setup choices across languages, never arbitrary query strings.
    const keepModel = model && currentId === model;
    if (fromQuota) {
      const install = document.querySelector("#install-return");
      if (install) returnAction(install, " →");
      const connected = document.querySelector("#steps .setup-return");
      if (connected) returnAction(connected);
    }
    const preview = url.hash === "#preview";
    // The example always previews Exa. Never publish an edited ID or query.
    if (preview || previewActive || (model && url.searchParams.get("model") !== (keepModel ? model : null))) {
      if (preview || !keepModel) for (const key of countKeys) url.searchParams.delete(key);
      else carryEstimate(url);
      if (preview) url.searchParams.set("model", "exa/search");
      else if (keepModel) url.searchParams.set("model", model);
      else url.searchParams.delete("model");
      previewActive = preview;
    }
    if (url.href !== location.href && ["https:", "http:"].includes(url.protocol)) {
      history.replaceState(history.state, "", url);
    }
    const catalog = document.querySelector("#inspect-catalog");
    if (catalog) {
      const choices = inspectionChoices();
      const catalogChoices = new URLSearchParams(choices);
      if (exampleLanguage !== "python") catalogChoices.set("lang", exampleLanguage);
      for (const link of catalogLinks) link.search = catalogChoices.toString();
      const costHelp = document.querySelector("#cost-help");
      if (costHelp) {
        const url = new URL("text-cost/", location.href);
        url.search = catalogChoices.toString();
        // Only use a canonical ID from the embedded public price table.
        const canonical = publicId();
        const pricedId = pricedIds.find(id => id === canonical);
        if (pricedId) {
          // Include the example counts so the offline estimator can replay the same link.
          url.searchParams.set("model", pricedId);
          url.searchParams.set("input", "1000");
          url.searchParams.set("output", "200");
          const source = pastedCounts || (keepModel ? params : null);
          carryEstimate(url, source);
          if (source && countKeys.every(key => source.has(key) && url.searchParams.get(key))) {
            const settings = new URLSearchParams(catalogChoices);
            for (const key of countKeys) settings.set(key, url.searchParams.get(key));
            catalog.search = settings.toString();
          }
        }
        costHelp.href = url.href;
        const shortcut = document.querySelector("#inspect-cost");
        shortcut.hidden = !pricedId;
        if (shortcut.hidden) shortcut.removeAttribute("href");
        else shortcut.href = url.href;
      }
      // Keep other setup links tied to the original public ID.
      const hint = document.querySelector("#paste-hint");
      if (hint) hint.hidden = Boolean(keepModel);
      syncInspectionHelp(choices);
    }
    for (const [selector, path] of [["#windows-help", "windows/"], ["#upgrade-windows", "windows/#install"], ["#quota-help", "api-quota/"]]) {
      const help = document.querySelector(selector);
      if (!help) continue;
      const url = new URL(path, location.href);
      if (quotaReturn() && path.startsWith("windows/")) url.searchParams.set("return", "quota");
      if (windows && selector === "#quota-help") url.searchParams.set("shell", "cmd");
      if (python === "py -3") url.searchParams.set("python", "py");
      if (client.value) url.searchParams.set("client", client.value);
      if (exampleLanguage !== "python") url.searchParams.set("lang", exampleLanguage);
      if (keepModel && (selector !== "#quota-help" || dataApi)) {
        url.searchParams.set("model", model);
      }
      help.href = url.href;
    }
    for (const { link, base } of languageLinks) {
      const next = new URL(base);
      if (quotaReturn() && !preview) next.searchParams.set("return", "quota");
      if (client.value) next.searchParams.set("client", client.value);
      setRunnerParam(next, npx?.checked);
      if (exampleLanguage !== "python") next.searchParams.set("lang", exampleLanguage);
      if (preview) next.searchParams.set("model", "exa/search");
      else if (keepModel) {
        next.searchParams.set("model", model);
        carryEstimate(next);
      }
      if (windows) next.searchParams.set("shell", "cmd");
      if (python === "py -3") next.searchParams.set("python", "py");
      if (sections.has(location.hash)) next.hash = location.hash;
      link.href = next.href;
    }
  }

  function restoreLocation() {
    const ids = new URLSearchParams(location.search).getAll("client");
    const id = ids.length === 1 ? ids[0] : "";
    client.value = [...client.options].some(option => option.value === id) ? id : "";
    if (installHelp && (location.hash === "#install-help" || helpTargets.has(location.hash))) installHelp.open = true;
    if (recovery && (location.hash === "#resume" || location.hash === "#verify-archive")) {
      recovery.open = true;
      const choice = location.hash === "#verify-archive" ? archive : registry;
      choice.checked = true;
    }
    if (["#compat", "#upgrade"].includes(location.hash)) document.getElementById(location.hash.slice(1)).open = true;
    if (location.hash === "#preview") {
      const example = document.querySelector(".example");
      if (example) example.open = true;
    }
    if (!client.value || renderedClient !== client.value) update();
    if (location.hash === "#client-preview") {
      const preview = document.getElementById("client-preview");
      if (preview) preview.open = true;
    }
    if (location.hash === "#verify" && !document.querySelector("#verify")) {
      const url = new URL(location.href);
      url.hash = "#connect";
      if (url.protocol === "https:" || url.protocol === "http:") {
        history.replaceState(history.state, "", url);
      }
      document.querySelector("#connect")?.scrollIntoView({ block: "start" });
    }
    syncLanguageLinks();
  }

  installHelp?.addEventListener("toggle", () => {
    if (installHelp.open && helpTargets.has(location.hash)) return;
    if (!installHelp.open && !helpTargets.has(location.hash) && location.hash !== "#install-help") return;
    const url = new URL(location.href);
    if (url.protocol !== "https:" && url.protocol !== "http:") return;
    url.hash = installHelp.open ? "#install-help" : "#install";
    syncLanguageLinks(url);
  });

  // Native disclosure clicks do not set a fragment. Keep language links and
  // reloads on the active panel without scrolling or adding history entries.
  for (const panel of document.querySelectorAll("details#resume, details#upgrade, details#compat, details.example")) {
    panel.addEventListener("toggle", () => {
      const section = panel === recovery && archive.checked ? "#verify-archive" : "#" + (panel.id || "preview");
      if (panel.open === (location.hash === section)) return;
      const url = new URL(location.href);
      if (url.protocol !== "https:" && url.protocol !== "http:") return;
      url.hash = panel.open ? section : panel.id ? "#install" : "#inspect";
      syncLanguageLinks(url);
    });
  }

  recovery?.addEventListener("change", event => {
    if (event.target !== archive && event.target !== registry) return;
    const url = new URL(location.href);
    url.hash = archive.checked ? "#verify-archive" : "#resume";
    if (url.protocol === "https:" || url.protocol === "http:") {
      history.replaceState(history.state, "", url);
    }
    syncLanguageLinks();
  });

  client.addEventListener("change", () => {
    const url = new URL(location.href);
    if (model && currentId !== model) url.searchParams.delete("model");
    if (client.value) {
      url.searchParams.set("client", client.value);
      url.hash = document.querySelector("#client-preview")?.open ? "#client-preview" : "#connect";
    } else {
      url.searchParams.delete("client");
      if (url.hash === "#verify") url.hash = "#connect";
    }
    if (url.protocol === "https:" || url.protocol === "http:") {
      history.replaceState(history.state, "", url);
    }
    update();
    syncLanguageLinks();
  });
  // Query changes during history traversal can suppress hashchange.
  window.addEventListener("popstate", restoreLocation);
  window.addEventListener("hashchange", restoreLocation);
  window.addEventListener("pageshow", event => {
    if (event.persisted) restoreLocation();
  });
  // The runner is bound before the language links and pricing data are initialized.
  syncRunnerLinks = syncLanguageLinks;
  restoreLocation();
  const picker = document.querySelector("#client-picker");
  const fallback = document.querySelector("#client-fallback");
  if (picker && fallback && !fallback.open) {
    picker.hidden = false;
    fallback.hidden = true;
  }
})();
