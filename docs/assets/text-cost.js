(() => {
  const get = id => document.getElementById(id);
  const zh = document.documentElement.lang.startsWith("zh");
  const t = (en, cn) => zh ? cn : en;
  const format = count => count.toLocaleString(zh ? "zh-CN" : "en-US");
  const { generated_at, models, tools = {} } = JSON.parse(get("text-prices").textContent);
  // Keep the comparison fragment intact when jumping to the model filter.
  const skip = get("skip-filter");
  if (skip) skip.onclick = event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    get("filter").focus();
  };
  const model = get("model");
  const params = new URLSearchParams(location.search);
  const ambiguousModel = params.getAll("model").length > 1;
  const hasCounts = params.has("input") || params.has("output");
  // Only a fresh calculator may supply a default model for a single estimate.
  const missingModel = hasCounts && !params.get("model");
  const initial = ambiguousModel || missingModel ? "" : params.get("model") ?? "alibaba/qwen3.7-flash";
  model.add(new Option(t("Choose a model", "选择模型"), ""));
  for (const id of Object.keys(models)) model.add(new Option(id, id));
  model.value = Object.hasOwn(models, initial) ? initial : "";
  get("date").textContent = generated_at.replace("T", " ").replace(/Z$/, " UTC");
  const fragment = new URLSearchParams((location.hash || "").slice(1));
  function snapshotStamp(fields) {
    const stamp = fields.get("catalog");
    return fields.getAll("catalog").length === 1 && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(stamp) &&
      Number.isFinite(Date.parse(stamp)) ? stamp : null;
  }
  function showSnapshot(stamp) {
    const warning = get("snapshot-warning");
    warning.hidden = !stamp || stamp === generated_at;
    warning.textContent = warning.hidden ? "" : t(
      "The catalog used a different snapshot (" + stamp + "). This estimate uses the prices dated above. Check live prices before sending a request.",
      "目录使用的是另一份快照（" + stamp + "）。本页按上方时间的价格估算，发送请求前请核对实时价格。"
    );
  }
  let originalStamp = snapshotStamp(fragment);
  showSnapshot(originalStamp);
  if (params.has("model")) {
    get("input").value = "1000";
    get("output").value = "200";
  }
  // A truncated or duplicate count can silently change the price tier.
  function validCount(values, field) {
    return values.length === 1 && /^[0-9]{1,9}$/.test(values[0]) &&
      Number(values[0]) >= (field === "input" ? 1 : 0) && Number(values[0]) <= 100000000;
  }
  function digits(raw) {
    const text = raw.trim().replace(/[０-９]/g, digit => String(digit.charCodeAt(0) - 0xff10));
    const grouped = /^[1-9][0-9]{0,2}([,， \u00a0\u202f])[0-9]{3}(?:\1[0-9]{3})*$/.test(text);
    return grouped ? text.replace(/[^0-9]/g, "") : text;
  }
  function tokens(key) {
    const field = get(key);
    if (field.type !== "text") return field.valueAsNumber;
    const count = digits(field.value);
    return validCount([count], key) ? Number(count) : NaN;
  }
  const missingCounts = [];
  if (hasCounts) {
    for (const field of ["input", "output"]) {
      const values = params.getAll(field);
      const valid = validCount(values, field);
      get(field).value = valid ? values[0] : "";
      if (!valid) missingCounts.push(field);
    }
  }

  // Rates have at most six decimal places in USD per million tokens.
  function cost(tokens, rate) {
    return BigInt(tokens) * BigInt(Math.round(rate * 1e6));
  }
  function usd(amount) {
    const digits = String(amount).padStart(13, "0");
    const fraction = digits.slice(-12).replace(/0+$/, "");
    return "$" + digits.slice(0, -12) + (fraction ? "." + fraction : "");
  }
  function quote(row, prompt, output) {
    const [threshold, inputRate, outputRate] = row.tiers.filter(tier => tier[0] <= prompt).at(-1);
    const a = cost(prompt, inputRate);
    const b = cost(output, outputRate);
    return { threshold, inputRate, outputRate, a, b, total: a + b };
  }

  const compare = get("compare");
  const filter = get("filter");
  const compareShare = get("compare-share");
  const shareChoice = get("share-choice");
  const includeModel = get("include-model");
  if (includeModel) includeModel.onchange = () => update();
  function editRequest() {
    filter.focus({ preventScroll: true });
    filter.scrollIntoView({ block: "start" });
  }
  get("edit-request").onclick = editRequest;
  compare.onkeydown = event => {
    if (event.key !== "Escape" || event.defaultPrevented || event.isComposing ||
        event.ctrlKey || event.metaKey || event.shiftKey || event.altKey ||
        !event.target.closest("#ranking, #rank-jumps, #more")) return;
    event.preventDefault();
    editRequest();
  };
  const requestedFilter = fragment.get("filter") || "";
  // A language switch must not broaden an empty comparison or expose an unmatched query.
  let refilter = fragment.has("refilter") && !requestedFilter && !model.value;
  const validFilter = value => /^[A-Za-z0-9._:/-]{0,160}$/.test(value);
  const invalidComparison = params.has("filter") || (fragment.has("filter") && !requestedFilter) ||
    (fragment.has("compare") && [...fragment.keys()].some(key => !["compare", "catalog", "filter", "refilter"].includes(key))) ||
    fragment.getAll("filter").length > 1 || !validFilter(requestedFilter) ||
    (fragment.has("compare") && (fragment.getAll("compare").length !== 1 || fragment.get("compare") !== "")) ||
    (!fragment.has("compare") && requestedFilter && initial && !initial.toLowerCase().includes(requestedFilter.toLowerCase()));
  if (invalidComparison) {
    model.value = "";
    refilter = true;
  }
  else if (fragment.has("compare")) compare.open = true;
  function calculatorHash(comparing, stamp) {
    const query = filter.value.trim().toLowerCase();
    const fields = new URLSearchParams();
    if (query && validFilter(query) && Object.keys(models).some(id =>
      (comparing || !model.value || model.value === id) && id.toLowerCase().includes(query))) fields.set("filter", query);
    if (refilter || (query && !fields.has("filter") && !model.value)) fields.set("refilter", "1");
    if (stamp) fields.set("catalog", stamp);
    if (!comparing) return fields.toString();
    return "#compare" + (fields.toString() ? "&" + fields : "");
  }
  const back = get("return-ranking");
  let expanded = 10;
  let selection = params.has("model") ? model.value : "";
  let returning = false;
  let lastQuery;
  back.onclick = () => {
    returning = true;
    compare.open = true;
    // Reprice before the browser paints the reopened list. The toggle event is queued.
    update();
  };
  compare.ontoggle = () => {
    if (!returning || !compare.open) {
      returning = false;
      update();
      return;
    }
    returning = false;
    const target = get("ranking").querySelector('[aria-current="true"]') || compare.querySelector("summary");
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: "center" });
  };
  let undoAdjustment;
  function offerAdjustment(button, limit, prompt, output) {
    const keepInput = prompt < limit;
    const count = limit - (keepInput ? prompt : output);
    const key = keepInput ? "output" : "input";
    const field = get(key);
    button.hidden = false;
    button.textContent = count > 0
      ? t((keepInput ? "Set output to " : "Set input to ") + format(count) + (count === 1 ? " token" : " tokens"),
          (keepInput ? "将输出调整为 " : "将输入调整为 ") + format(count) + " token")
      : t("Edit both token counts", "修改输入和输出 token 数");
    button.onclick = () => {
      if (count > 0) {
        undoAdjustment = { key, previous: keepInput ? output : prompt };
        field.value = String(count);
        update();
      }
      field.focus();
      field.select();
    };
  }
  function renderComparison() {
    const key = JSON.stringify([filter.value, tokens("input"), tokens("output")]);
    if (key !== lastQuery) {
      expanded = 10;
      lastQuery = key;
    }
    // Counts can change the ranking without changing the selected model.
    back.hidden = !selection || compare.open;
    if (!compare.open) return;
    const list = get("ranking");
    const note = get("coverage");
    const more = get("more");
    const jumps = get("rank-jumps");
    if (jumps) jumps.hidden = true;
    list.replaceChildren();
    get("request-size").textContent = "";
    more.hidden = true;
    if (shareChoice) shareChoice.hidden = true;
    compareShare.disabled = true;
    compareShare.hidden = true;
    get("comparison-help").hidden = true;
    const recover = get("recover-comparison");
    recover.hidden = true;
    recover.onclick = null;
    get("offline-comparison").hidden = true;
    get("compare-python").textContent = "";
    if (!get("input").validity.valid || !get("output").validity.valid) {
      note.textContent = t("Enter valid token counts above.", "请先填写有效的 token 数。");
      return;
    }
    const prompt = tokens("input");
    const output = tokens("output");
    const counts = zh ? "输入 " + prompt.toLocaleString("zh-CN") + " · 输出 " + output.toLocaleString("zh-CN") + " token"
      : prompt.toLocaleString("en-US") + " input · " + output.toLocaleString("en-US") + " output tokens";
    get("request-size").textContent = counts + (filter.value.trim() ? " · " + filter.value.trim() : "");
    const query = get("filter").value.trim().toLowerCase();
    let skipped = 0;
    let largest = 0;
    const rows = [];
    for (const [id, row] of Object.entries(models)) {
      if (refilter || !id.toLowerCase().includes(query)) continue;
      if (row.context && prompt + output > row.context) {
        largest = Math.max(largest, row.context);
        skipped++;
        continue;
      }
      rows.push({ id, context: row.context, ...quote(row, prompt, output) });
    }
    rows.sort((a, b) => a.total === b.total ? (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
      : a.total < b.total ? -1 : 1);
    const selectedRank = selection ? rows.findIndex(row => row.id === selection) + 1 : 0;
    if (selectedRank) expanded = Math.max(expanded, 10 * Math.ceil(selectedRank / 10));
    if (!rows.length) {
      recover.hidden = false;
      if (skipped) {
        const excess = prompt + output - largest;
        note.textContent = t(
          "All matches exceed their limits. The largest context is " + largest.toLocaleString("en-US") +
            " tokens. Reduce combined input and output by at least " + excess.toLocaleString("en-US") + (excess === 1 ? " token." : " tokens."),
          "所有匹配模型均超限。最大上下文为 " + largest.toLocaleString("zh-CN") +
            " token，输入和输出合计至少需减少 " + excess.toLocaleString("zh-CN") + " token。");
        offerAdjustment(recover, largest, prompt, output);
      } else {
        note.textContent = t("No text prices match this filter. Try a shorter model ID.", "没有匹配的文本报价，请缩短模型 ID 或清除筛选。");
        if (refilter) note.textContent = t(
          "The previous filter had no matches. Enter another filter or compare all models.",
          "之前的筛选没有匹配结果。请重新输入筛选条件，或比较全部模型。");
        recover.textContent = t("Clear filter and keep token counts", "清除筛选并保留 token 数");
        recover.onclick = () => {
          filter.value = "";
          applyFilter();
          compare.querySelector("summary").focus();
        };
      }
      return;
    }
    // Only offer an explicit choice present in the current, eligible ranking.
    if (shareChoice && includeModel) {
      const eligible = selectedRank && selection === model.value ? selection : "";
      if (includeModel.value !== eligible) includeModel.checked = false;
      includeModel.value = eligible;
      shareChoice.hidden = !eligible;
      get("share-model-id").textContent = eligible;
    }
    compareShare.disabled = false;
    compareShare.hidden = false;
    get("comparison-help").hidden = false;
    get("offline-comparison").hidden = false;
    get("compare-python").textContent = offlineCommand(true);
    note.textContent = rows.length + t(" estimates · ", " 个估算结果 · ") + skipped +
      t(" over the context limit", " 个超过上下文上限");
    if (rows.every(row => !row.context)) {
      note.textContent += t(" · All remaining context limits are unknown. Verify capacity before use.",
        " · 剩余模型的上下文上限均未知，请先确认能否处理本次用量。");
    }
    let shown = 0;
    function appendPage() {
      for (const row of rows.slice(shown, expanded)) {
        const item = document.createElement("li");
        const select = document.createElement("button");
        select.type = "button";
        select.textContent = row.id;
        if (row.id === selection) select.ariaCurrent = "true";
        select.onclick = () => {
          selection = row.id;
          model.value = row.id;
          compare.open = false;
          update();
          get("result").focus();
        };
        const amount = document.createElement("strong");
        amount.textContent = usd(row.total);
        item.append(select, amount);
        const warnings = [];
        if (!row.context) warnings.push(t("Context unknown", "上下文上限未知"));
        if (row.id.endsWith(":free")) warnings.push(t("Verify free eligibility", "请核实免费资格"));
        const next = models[row.id].tiers.find(([start]) => start > prompt && start <= 100000000 &&
          row.context && start + output <= row.context);
        if (row.threshold) warnings.push(t("Tier from ", "当前档起点 ") + format(row.threshold) + t(" input tokens", " 输入 token"));
        if (next) {
          const total = usd(quote(models[row.id], next[0], output).total);
          warnings.push(t("Next tier at " + format(next[0]) + " input tokens: " + total + " total",
            "下一档输入 " + format(next[0]) + " token，整次 " + total));
        }
        select.ariaDescription = [
          t("Estimated cost per request", "每次请求预估费用") + " " + amount.textContent + " USD",
          ...warnings
        ].join(" · ");
        if (warnings.length) {
          const note = document.createElement("small");
          note.textContent = warnings.join(" · ");
          item.append(note);
        }
        list.append(item);
        shown++;
      }
      more.hidden = shown === rows.length;
      if (jumps) jumps.hidden = shown <= 10;
    }
    if (jumps) {
      const jumpTo = index => {
        const target = list.children[index]?.querySelector("button");
        if (!target) return;
        target.focus({ preventScroll: true });
        target.scrollIntoView({ block: "center" });
      };
      get("rank-first").onclick = () => jumpTo(0);
      const current = get("rank-selected");
      current.hidden = selectedRank <= 1;
      current.textContent = t("Selected · #" + selectedRank, "已选 · 第 " + selectedRank + " 项");
      current.onclick = () => jumpTo(selectedRank - 1);
    }
    more.onclick = () => {
      const next = shown;
      expanded += 10;
      appendPage();
      list.children[next]?.querySelector("button").focus();
    };
    appendPage();
  }

  const share = get("share");
  const manual = get("manual");
  const status = get("status");
  let revision = 0;
  const comparisonStatus = get("compare-status");
  const comparisonManual = get("compare-manual");
  share.addEventListener("click", () => copyLink(false, status, manual));
  compareShare.onclick = () => copyLink(true, comparisonStatus, comparisonManual);
  const commandStatus = get("command-status");
  const commandManual = get("command-manual");
  const offlineComparison = get("offline-comparison");
  let commandRevision = 0;
  offlineComparison.ontoggle = () => {
    if (offlineComparison.open) return;
    // Closing this disclosure must not cancel a separate comparison link copy.
    commandRevision++;
    commandStatus.textContent = "";
    commandManual.hidden = true;
    commandManual.value = "";
  };
  get("copy-python").onclick = () => copyLink(true, commandStatus, commandManual, true);
  const estimateStatus = get("estimate-command-status");
  const estimateManual = get("estimate-command-manual");
  get("copy-estimate-python").onclick = () => copyLink(false, estimateStatus, estimateManual, true);
  function shareUrl(comparing) {
    const url = new URL(zh ? "zh/text-cost/" : "text-cost/", "https://sandbaseai.github.io/cli/");
    if (comparing) {
      if (includeModel?.checked && !shareChoice.hidden && includeModel.value === model.value) {
        url.searchParams.set("model", model.value);
      }
      url.hash = calculatorHash(true, generated_at);
    } else {
      url.searchParams.set("model", model.value);
      url.hash = calculatorHash(false, generated_at);
    }
    for (const field of ["input", "output"]) url.searchParams.set(field, tokens(field));
    return url.href;
  }
  const clients = new Set(["codex", "claude-code", "cursor", "windsurf", "gemini-cli", "opencode", "hermes", "openclaw", "cursor-cli", "warp", "kimi-cli", "minimax-code", "rovo", "qwen-code", "kiro", "kiro-cli", "amp", "crush", "iflow-cli", "antigravity", "trae", "qoder", "workbuddy", "pi", "claude-desktop", "cowork", "chatgpt"]);
  const single = key => params.getAll(key).length === 1 ? params.get(key) : null;
  const client = single("client");
  const language = single("lang");
  const windows = single("shell") === "cmd";
  let windowsPython = single("python") === "py";
  // Navigation keeps local setup choices. Shared estimates only carry calculation inputs.
  function setupQuery(prefix) {
    const choices = new URLSearchParams();
    if (windowsPython) choices.set("python", "py");
    if (windows) choices.set("shell", "cmd");
    if (clients.has(client)) choices.set("client", client);
    if (["js", "go"].includes(language)) choices.set("lang", language);
    return choices.toString() ? prefix + choices : "";
  }
  const launchers = [get("python-launcher"), get("compare-python-launcher")];
  function syncLauncher() {
    for (const toggle of launchers) toggle.checked = windowsPython;
    for (const anchor of [get("catalog-prices"), get("free-eligibility")]) {
      if (!anchor?.href) continue;
      const url = new URL(anchor.href);
      url.search = setupQuery("?");
      anchor.href = url.href;
    }
  }
  syncLauncher();
  for (const toggle of launchers) toggle.onchange = () => {
    windowsPython = toggle.checked;
    syncLauncher();
    update();
  };
  function offlineCommand(comparing) {
    return (windowsPython ? "py -3" : "python3") + " examples/python/estimate_text.py '" + shareUrl(comparing) + "'";
  }
  function resetCopyFeedback() {
    for (const label of [status, comparisonStatus, commandStatus, estimateStatus]) label.textContent = "";
    for (const field of [manual, comparisonManual, commandManual, estimateManual]) {
      field.hidden = true;
      field.value = "";
    }
  }
  async function copyLink(comparing, status, manual, command = false) {
    if (comparing ? !compare.open || compareShare.disabled : get("details").hidden) return;
    const current = ++revision;
    const started = commandRevision;
    const stale = () => current !== revision || (comparing && command &&
      (!offlineComparison.open || started !== commandRevision));
    resetCopyFeedback();
    const value = command ? offlineCommand(comparing) : shareUrl(comparing);
    try {
      await navigator.clipboard.writeText(value);
      if (stale()) return;
      manual.hidden = true;
      status.textContent = command ? t("Command copied.", "命令已复制。") : t("Link copied.", "链接已复制。");
    } catch {
      if (stale()) return;
      status.textContent = command ? t("Copy the selected command manually.", "请手动复制选中的命令。")
        : t("Copy the selected link manually.", "请手动复制选中的链接。");
      manual.value = value;
      manual.hidden = false;
      manual.select();
    }
  }
  let initialized = false;
  function syncAddress(link) {
    if (!initialized || !["https:", "http:"].includes(location.protocol)) return;
    // Only reuse validated calculator fields. Never copy the alternate language path.
    const url = new URL(location.href);
    url.search = link.search;
    if (compare.open && !model.value) url.searchParams.delete("model");
    url.hash = calculatorHash(compare.open, originalStamp || generated_at);
    if (url.href === location.href || typeof history === "undefined") return;
    try { history.replaceState(history.state, "", url); }
    catch { /* Restricted embeds can still calculate and copy explicit links. */ }
  }
  // Remember only valid numbers for this page session, never raw clipboard text.
  const lastCounts = new Map();
  const restoreCounts = get("restore-counts");
  function update(deferAddress = false) {
    if (model.value || filter.value.trim()) refilter = false;
    const warning = get("link-warning");
    const recoverable = [];
    for (const key of ["input", "output"]) {
      const field = get(key);
      if (field.type !== "text") continue;
      const value = tokens(key);
      const valid = Number.isFinite(value);
      if (valid) lastCounts.set(key, value);
      else if (lastCounts.has(key)) recoverable.push(key);
      field.setCustomValidity(valid ? "" : get("count-warning").textContent);
      field.setAttribute("aria-invalid", String(!valid));
    }
    if (restoreCounts) {
      restoreCounts.hidden = !recoverable.length;
      restoreCounts.onclick = null;
      if (recoverable.length) {
        const counts = recoverable.map(key => {
          const label = key === "input" ? t("input", "输入") : t("output", "输出");
          return label + " " + format(lastCounts.get(key));
        });
        restoreCounts.textContent = t("Restore ", "恢复") + counts.join(t(", ", "、"));
        restoreCounts.onclick = () => {
          for (const key of recoverable) get(key).value = String(lastCounts.get(key));
          update();
          get(recoverable[0]).focus();
        };
      } else if (undoAdjustment) {
        const { key, previous } = undoAdjustment;
        const label = key === "input" ? t("input", "输入") : t("output", "输出");
        restoreCounts.hidden = false;
        restoreCounts.textContent = t("Undo adjustment · restore ", "撤销调整 · 恢复") + label + " " + format(previous);
        restoreCounts.onclick = () => {
          undoAdjustment = undefined;
          get(key).value = String(previous);
          update();
          get(key).focus();
        };
      }
    }
    const countWarning = get("count-warning");
    if (countWarning) countWarning.hidden = get("input").validity.valid && get("output").validity.valid;
    const fields = missingCounts.filter(field => !get(field).validity.valid)
      .map(field => field === "input" ? t("input tokens", "输入 token 数") : t("output tokens", "输出 token 数"));
    if ((ambiguousModel || (missingModel && !compare.open)) && !model.value) fields.push(t("model ID", "模型 ID"));
    if (invalidComparison && refilter && !compare.open && !model.value) fields.push(t("comparison filter", "比较筛选条件"));
    warning.hidden = !fields.length;
    warning.textContent = fields.length ? t("Incomplete or conflicting link. Check ", "链接不完整或参数冲突，请核对") +
      fields.join(t(", ", "、")) + t(" before estimating.", "，再估算费用。") : "";
    renderComparison();
    revision++;
    resetCopyFeedback();
    const id = model.value;
    const row = models[id];
    const prompt = tokens("input");
    const output = tokens("output");
    const catalog = get("catalog-prices");
    if (catalog?.href) {
      const target = new URL(catalog.href);
      target.search = setupQuery("?");
      if (get("input").validity.valid && get("output").validity.valid) {
        target.searchParams.set("input", prompt);
        target.searchParams.set("output", output);
      }
      catalog.href = target.href;
    }
    const link = new URL(get("language").href);
    link.search = "";
    link.hash = calculatorHash(compare.open, originalStamp);
    link.searchParams.set("model", id);
    // The URL reader accepts decimal digits only, even for valid HTML numbers like 1e3.
    for (const field of ["input", "output"]) {
      const count = get(field);
      link.searchParams.set(field, count.validity.valid ? String(tokens(field)) : "");
    }
    link.search += setupQuery("&");
    get("language").href = link.href;
    if (!deferAddress) syncAddress(link);
    const selected = get("estimate-model");
    selected.textContent = "";
    selected.href = "";
    selected.hidden = true;
    get("details").hidden = true;
    get("estimate").textContent = "";
    const variant = get("variant-cost");
    if (variant) {
      variant.hidden = true;
      variant.textContent = "";
    }
    get("python").textContent = "";
    const adjust = get("adjust-count");
    adjust.hidden = true;
    adjust.onclick = null;
    let error = "";
    if (!row && !id && (compare.open || missingModel)) {
      get("error").textContent = "";
      return;
    }
    if (!row) error = t("No supported text price. Choose a listed model.", "当前型号没有可用文本报价，请从列表选择。");
    else if (!get("input").validity.valid || !get("output").validity.valid)
      error = t("Enter whole token counts. Input must be 1–100,000,000 and output 0–100,000,000.", "请填写整数。输入范围为 1 至 1 亿，输出范围为 0 至 1 亿。");
    else if (row.context && prompt + output > row.context) {
      const remaining = row.context - prompt;
      const excess = output - remaining;
      error = t("Context limit: ", "上下文上限为 ") + row.context +
        t(" tokens. Reduce input and output combined by at least ", " token。输入和输出合计至少减少 ") +
        excess + t(excess === 1 ? " token." : " tokens.", " token。");
      offerAdjustment(adjust, row.context, prompt, output);
      // Keep the selected model's recovery action above a long list of alternatives.
      if (compare.open && selection === id && !compareShare.disabled) {
        const coverage = get("coverage");
        const recover = get("recover-comparison");
        coverage.textContent += t(" · " + id + " is excluded. ", " · " + id + " 未列入比价。") + error;
        recover.textContent = adjust.textContent;
        recover.onclick = adjust.onclick;
        recover.hidden = false;
      }
    }
    get("error").textContent = error;
    if (error) return;
    const { threshold, inputRate, outputRate, a, b } = quote(row, prompt, output);
    selected.textContent = id;
    selected.href = "https://sandbaseai.github.io/cli/" + (zh ? "zh/" : "") +
      "catalog/?input=" + prompt + "&output=" + output + setupQuery("&") + "#filters=q=" + encodeURIComponent(id);
    selected.hidden = false;
    const unknownLimit = get("unknown-limit");
    if (unknownLimit) unknownLimit.hidden = Boolean(row.context);
    get("eligibility").hidden = !id.endsWith(":free");
    const paired = id.endsWith(":free") ? id.slice(0, -5) : "";
    const paid = paired && Object.hasOwn(models, paired) && models[paired];
    if (variant && paid?.context && prompt + output <= paid.context) {
      const cost = quote(paid, prompt, output);
      if (cost.inputRate > 0 || cost.outputRate > 0) {
        variant.textContent = t(
          `Same token counts on ${paired} would cost about ${usd(cost.total)}.`,
          `相同用量下，付费版 ${paired} 估算为 ${usd(cost.total)}。`
        );
        variant.hidden = false;
      }
    }
    const eligibility = get("free-eligibility");
    if (eligibility?.href) {
      const guide = new URL(eligibility.href);
      if (id.endsWith(":free")) guide.searchParams.set("model", id);
      else guide.searchParams.delete("model");
      eligibility.href = guide.href;
    }
    get("estimate").textContent = usd(a + b);
    for (const [key, label, count, rate, amount] of [
      ["input", t("Input", "输入"), prompt, inputRate, a],
      ["output", t("Output", "输出"), output, outputRate, b],
    ]) {
      get(key + "-count").textContent = label + " · " + format(count) + t(count === 1 ? " token" : " tokens", " token");
      get(key + "-rate").textContent = "$" + rate + t(" per million tokens", " / 百万 token");
      get(key + "-cost").textContent = usd(amount);
    }
    get("tier").textContent = threshold > 0
      ? t("Tier starts at ", "当前价格档位从 ") + format(threshold) + t(" input tokens", " 输入 token 起算") : "";
    // Compare whole requests at the nearest tier reachable with the same output.
    const boundary = row.tiers.map(tier => tier[0])
      .filter(start => start > 1 && start <= 100000000 && row.context && start + output <= row.context)
      .sort((a, b) => Math.abs(a - prompt) - Math.abs(b - prompt))[0];
    if (boundary) {
      const at = count => format(count) + t(" input", " 输入") + " = " + usd(quote(row, count, output).total);
      const comparison = t("Totals with " + format(output) + " output tokens",
        "跨档总价对比（输出 " + format(output) + " token）") + "\n" + at(boundary - 1) + "\n" + at(boundary);
      get("tier").textContent += (threshold ? "\n" : "") + comparison;
    }
    get("inspect").href = "../?model=" + encodeURIComponent(id) + "&input=" + prompt + "&output=" + output + setupQuery("&") + "#inspect";
    get("examples").href = "https://github.com/sandbaseai/sandbase/blob/main/" + row.doc + "#call-it";
    get("python").textContent = offlineCommand(false);
    get("details").hidden = false;
  }
  model.addEventListener("input", () => {
    selection = model.value;
    update();
  });
  for (const key of ["input", "output"]) {
    const field = get(key);
    field.addEventListener("input", () => {
      undoAdjustment = undefined;
      update();
    });
    // Validate the entire edit so pasting over part of a count preserves its other digits.
    field.onpaste = event => {
      const raw = event.clipboardData?.getData("text/plain");
      if (!raw || !event.cancelable || /^[0-9]+$/.test(raw)) return;
      event.preventDefault();
      undoAdjustment = undefined;
      const count = digits(raw);
      const next = field.value.slice(0, field.selectionStart) + count + field.value.slice(field.selectionEnd);
      const caret = field.selectionStart + count.length;
      field.value = /^[0-9]+$/.test(count) && validCount([digits(next)], key) ? next : "";
      if (field.value) field.setSelectionRange(caret, caret);
      update();
    };
  }
  function applyFilter(editing = false, pastedId) {
    refilter = false;
    const query = filter.value.trim().toLowerCase();
    const ids = Object.keys(models).filter(id => id.toLowerCase().includes(query));
    const fallback = get("catalog-fallback");
    const term = filter.value.trim();
    if (fallback && get("catalog-search")) {
      const lookup = /^[a-z0-9._-]+\/[a-z0-9._-]/i.test(term) || /^sandbase_[a-z0-9]+(?:_[a-z0-9]+)*$/.test(term);
      fallback.hidden = ids.length > 0 || !validFilter(term) || !lookup;
      get("catalog-search").href = "../catalog/" + setupQuery("?") +
        (fallback.hidden ? "" : "#filters=q=" + encodeURIComponent(term));
    }
    const previous = model.value;
    model.length = 1;
    for (const id of ids) model.add(new Option(id, id));
    model.options[0].text = ids.length
      ? t("Choose a model", "选择模型") + " (" + ids.length + ")"
      : t("No matches", "无匹配模型");
    const exact = ids.find(id => id.toLowerCase() === query);
    // Editing an exact ID takes precedence over a previously selected :free variant.
    // Restoring a shared filter must respect the model explicitly chosen in the URL.
    if (pastedId !== undefined) model.value = pastedId;
    else if (editing && exact) model.value = exact;
    // A single remaining match cannot stand in for a retired or mistyped linked ID.
    else if (ids.length === 1 && (editing || (!missingModel && !params.has("model")))) model.value = ids[0];
    else model.value = ids.includes(previous) ? previous : "";
    selection = model.value;
    update(editing);
  }
  // Use only names verified against the full catalog. Never reverse underscores.
  const toolId = name => Object.hasOwn(tools, name) && Object.hasOwn(models, tools[name]) ? tools[name] : "";
  // Commit a matched filter only after the user finishes editing.
  filter.onchange = () => {
    const id = toolId(filter.value.trim());
    if (id) {
      filter.value = id;
      applyFilter(true, id);
    }
    syncAddress(new URL(get("language").href));
  };
  function applyLinkedCounts(fields) {
    undoAdjustment = undefined;
    for (const key of ["input", "output"]) get(key).value = fields.get(key);
  }
  // Never navigate to pasted input.
  filter.onpaste = event => {
    const text = event.clipboardData?.getData("text/plain").trim();
    const catalog = /^https:\/\/sandbaseai\.github\.io\/cli\/(?:zh\/)?catalog\/(?:\?[^#]*)?#filters=(.*)$/.exec(text);
    if (catalog) {
      event.preventDefault();
      const params = new URL(text).searchParams;
      const match = /^q=([A-Za-z0-9._:/%-]+)$/.exec(catalog[1]);
      const term = match && new URLSearchParams(catalog[1]).get("q");
      const id = toolId(term) || term;
      const counts = params.has("input") || params.has("output");
      if (!id || !Object.hasOwn(models, id) ||
          [...params.keys()].some(key => !["input", "output", "client", "lang", "shell", "python"].includes(key) ||
            params.getAll(key).length !== 1) ||
          (params.has("client") && !/^[a-z0-9-]{1,48}$/.test(params.get("client"))) ||
          (params.has("lang") && !["js", "python", "go"].includes(params.get("lang"))) ||
          (params.has("shell") && params.get("shell") !== "cmd") ||
          (params.has("python") && params.get("python") !== "py") ||
          (counts && !["input", "output"].every(key => validCount(params.getAll(key), key)))) {
        const warning = get("link-warning");
        warning.hidden = false;
        warning.textContent = t("Catalog link not applied. Copy a text model ID, its MCP tool name or a complete estimate link.",
          "未应用目录链接。请复制文本模型 ID、对应的 MCP 工具名或完整的费用估算链接。");
        return;
      }
      if (counts) applyLinkedCounts(params);
      filter.value = id;
      applyFilter(true, id);
      filter.onchange();
      return;
    }
    // A partial command ID must never select a nearby text model.
    const line = text?.replace(/[ \t][\\^\x60]\r?\n[ \t]*/g, " ");
    const offline = /^(?:python3|py -3) examples\/python\/import_catalog\.py --show ([A-Za-z0-9][A-Za-z0-9._:/-]*)(?: --field [a-zA-Z0-9_][a-zA-Z0-9_-]*)?(?: --json)?$/.exec(line);
    const cli = /^(?:sandbase(?:\.cmd)?|npx(?:\.cmd)? (?:--registry=https:\/\/registry\.npmjs\.org )?-y @sandbaseai\/cli@latest)[ \t]+([^\r\n]+)$/.exec(line)?.[1];
    const agent = /^llm[ \t]+--model[ \t]+([A-Za-z0-9][A-Za-z0-9._:/-]*)$/.exec(cli || "") ||
      /^llm[ \t]+[a-z0-9-]+[ \t]+--model[ \t]+([A-Za-z0-9][A-Za-z0-9._:/-]*)[ \t]+--dry-run$/.exec(cli || "");
    const inspect = /^inspect([ \t].+)$/.exec(cli || "");
    // A client selects credentials, never a different price. Ignore at most one selector.
    const args = inspect?.[1].replace(/[ \t]--client(?:=|[ \t]+)[a-z0-9][a-z0-9-]{0,47}(?=[ \t]|$)/, "").trimEnd();
    const command = args && /^[ \t]+(?:(?:--json|-j)[ \t]+)?(?:--name(?:[ \t]+|=)|-n[ \t]*)?(["']?)([A-Za-z0-9][A-Za-z0-9._:/-]*)\1(?:[ \t]+(?:--json|-j))?$/.exec(args);
    const reference = offline?.[1] || agent?.[1] || command?.[2];
    const tool = toolId(reference || text);
    if (reference || tool) {
      event.preventDefault();
      filter.value = tool || reference;
      applyFilter(true, Object.hasOwn(models, filter.value) ? filter.value : "");
      filter.onchange();
      return;
    }
    if (!/^https:\/\/sandbaseai\.github\.io\/cli\/(?:zh\/)?(?:text-cost\/)?\?/.test(text)) return;
    const url = new URL(text);
    const inspection = !url.pathname.endsWith("/text-cost/");
    if (inspection && url.hash !== "#inspect") return;
    event.preventDefault();
    const query = url.searchParams;
    const hash = new URLSearchParams(inspection ? "" : url.hash.slice(1));
    const id = query.get("model");
    const term = hash.get("filter") || "";
    const comparing = hash.has("compare");
    const stamp = snapshotStamp(hash);
    const unique = (fields, allowed) => [...fields.keys()].every(key =>
      allowed.includes(key) && fields.getAll(key).length === 1);
    if (!unique(query, ["model", "input", "output", "client", "shell", "python", "lang"]) ||
        (query.has("lang") && !["python", "js", "go"].includes(query.get("lang"))) ||
        !unique(hash, ["compare", "filter", "catalog"]) || (hash.has("catalog") && !stamp) ||
        !validCount(query.getAll("input"), "input") || !validCount(query.getAll("output"), "output") ||
        (hash.has("filter") && !term) || !validFilter(term) || (id !== null && !Object.hasOwn(models, id)) ||
        (comparing ? hash.get("compare") !== "" : !id) ||
        (id && !id.toLowerCase().includes(term.toLowerCase()))) {
      const warning = get("link-warning");
      warning.hidden = false;
      warning.textContent = t("Link not applied. Check the model, filter and both token counts.",
        "未应用链接。请检查型号、筛选词和输入输出 token 数。");
      return;
    }
    originalStamp = stamp;
    showSnapshot(stamp);
    applyLinkedCounts(query);
    filter.value = term;
    compare.open = comparing;
    applyFilter(false, id || "");
  };
  filter.addEventListener("input", () => {
    // Resolve only exact snapshot IDs. A partial store path must not select a nearby model.
    let pasted = filter.value.trim();
    const recordPath = pasted.replaceAll("\\", "/").replace(/^\.\//, "");
    if (/^(?:docs\/models\/[^\s?#\\]+\.md|catalog\/models\/[^\s?#\\]+\.json)$/.test(recordPath)) {
      pasted = "https://github.com/sandbaseai/sandbase/blob/main/" + recordPath;
    }
    const store = /^https:\/\/www\.sandbase\.ai\/(models?|apis)\/([^\s?#\\]+?)\/?(?:#[^\s]*)?$/.exec(pasted);
    const doc = /^https:\/\/(?:github\.com\/sandbaseai\/sandbase\/blob\/|raw\.githubusercontent\.com\/sandbaseai\/sandbase\/(?:refs\/heads\/)?)(?:main|[0-9a-fA-F]{40})\/(?:docs\/models\/([^\s?#\\]+)\.md|catalog\/models\/([^\s?#\\]+)\.json)(?:\?plain=1)?(?:#[^\s]*)?$/.exec(pasted);
    if (store || doc) {
      let id = "";
      try {
        id = decodeURIComponent(store ? store[2] : doc[1] ?? doc[2]);
        if (doc) id = id.replace(/~([\dA-F]{2})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
      } catch { /* Keep malformed links unmatched. */ }
      if (store?.[1] === "models" && /^deepseek\/deepseek-v4\.1-flash(?:-1214)?-free$/.test(id)) {
        id = id.slice(0, -5) + ":free";
      }
      if (validFilter(id) && /^[a-z0-9._-]+\/[a-z0-9._-]/i.test(id)) {
        filter.value = id;
        applyFilter(true, Object.hasOwn(models, id) ? id : "");
        return;
      }
    }
    const value = filter.value.trim();
    if (['``', '""', "''", "“”", "‘’", "「」"].includes(value[0] + value.at(-1)) &&
        Object.hasOwn(models, value.slice(1, -1))) filter.value = value.slice(1, -1);
    applyFilter(true);
  });
  if (!ambiguousModel && !invalidComparison && requestedFilter) {
    filter.value = requestedFilter;
    applyFilter();
  } else update();
  initialized = true;
})();
