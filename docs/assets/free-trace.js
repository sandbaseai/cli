(() => {
  const panel = document.getElementById("trace-reader");
  const input = document.getElementById("trace-file");
  const paste = document.getElementById("trace-paste");
  const result = document.getElementById("trace-result");
  const output = result.querySelector("code");
  const message = document.getElementById("trace-message");
  const zh = document.documentElement.lang.startsWith("zh");
  let revision = 0;

  // Keep only the two support fields from SDK or CLI diagnostics. Never echo
  // file names, parser errors, server messages or arbitrary JSON properties.
  function extract(text) {
    let report = JSON.parse(text);
    const free = report.error?.free_model_trace;
    const upstream = report.error?.upstream_trace;
    if (free !== undefined || upstream !== undefined) {
      if ("model" in report || "utc" in report || (free !== undefined && upstream !== undefined)) throw new Error();
      if (upstream !== undefined) {
        if (report.error.code !== "UPSTREAM") throw new Error();
        report = upstream;
      } else {
        if (!["INSUFFICIENT_BALANCE", "TOOL_ERROR"].includes(report.error.code)) throw new Error();
        report = free;
      }
    } else if (!("model" in report)) {
      const fields = [["request_utc", "request_id"], ["requestUtc", "requestId"], ["RequestUTC", "RequestID"]]
        .find(pair => Object.hasOwn(report, pair[0]) && Object.keys(report).every(key => pair.includes(key)));
      if (!fields) throw new Error();
      const stamp = report[fields[0]];
      if (typeof stamp !== "string" || !stamp.endsWith("Z")) throw new Error();
      report = { utc: stamp.slice(0, -1) + "+00:00", request_id: report[fields[1]] };
    } else if (!["deepseek/deepseek-v4.1-flash:free", "deepseek/deepseek-v4.1-flash-1214:free"].includes(report.model)) {
      throw new Error();
    }
    const { utc, request_id: id } = report;
    if (typeof utc !== "string" || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\+00:00$/.test(utc) ||
        utc.startsWith("0000") || new Date(utc).toISOString() !== utc.slice(0, 19) + ".000Z") throw new Error();
    const trace = { utc };
    if (typeof id === "string" && /^[a-fA-F0-9-]{16,64}$/.test(id)) trace.request_id = id;
    return trace;
  }

  function clear() {
    revision++;
    paste.value = input.value = "";
    output.textContent = message.textContent = "";
    result.hidden = true;
  }

  document.getElementById("trace-clear").onclick = () => {
    clear();
    message.textContent = zh ? "已清除页面上的反馈信息。" : "Support details cleared from this page.";
    paste.focus();
  };

  function show(text) {
    const trace = extract(text);
    output.textContent = JSON.stringify(trace);
    message.textContent = trace.request_id
      ? (zh ? "分享前请核对时间和请求 ID。" : "Review the time and request ID before sharing.")
      : (zh ? "未找到有效的请求 ID，只需提供时间。" : "No valid request ID found. Share only the time.");
    result.querySelector("pre + button").textContent = result.querySelector("pre").dataset.copy;
    result.hidden = false;
  }

  function invalid() {
    message.textContent = zh
      ? "请使用 SDK 请求时间和 ID 字段、check_free_chat.py 的诊断 JSON 或含 free_model_trace 或 upstream_trace 的 CLI 错误 JSON（最大 64 KiB）。"
      : "Use SDK time and ID fields, check_free_chat.py JSON or CLI error JSON containing free_model_trace or upstream_trace (up to 64 KiB).";
  }

  function readPaste(text) {
    clear();
    if (!text) return;
    try {
      if (text.length > 65536 || new TextEncoder().encode(text).length > 65536) throw new Error();
      show(text);
    } catch {
      invalid();
    }
  }
  paste.onpaste = event => {
    if (!event.clipboardData) return;
    event.preventDefault();
    readPaste(event.clipboardData.getData("text/plain"));
  };
  paste.oninput = () => {
    // Multiline insertion can emit more input events after readPaste clears the field.
    if (paste.value) readPaste(paste.value);
  };

  input.onchange = async () => {
    const file = input.files[0];
    clear();
    if (!file) return;
    const current = revision;
    try {
      if (file.size > 65536) throw new Error();
      const text = await file.text();
      if (current === revision) show(text);
    } catch {
      if (current === revision) invalid();
    }
  };
  panel.ontoggle = () => { if (!panel.open) clear(); };
  window.addEventListener("pagehide", clear);
  panel.hidden = false;
  function openLinkedReader() {
    if (location.hash === "#trace-reader") panel.open = true;
  }
  window.addEventListener("hashchange", openLinkedReader);
  openLinkedReader();
})();
