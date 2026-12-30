(() => {
  const zh = document.documentElement.lang.startsWith("zh");
  const search = document.getElementById("client-search");
  const input = document.getElementById("client-query");
  const status = document.getElementById("client-count");
  const openGuide = document.getElementById("client-open");
  const guides = document.querySelector(".walkthroughs");
  const groups = [...document.querySelectorAll(".clients")];
  const more = document.getElementById("more");
  const moreTitle = more.textContent;
  const normalize = value => value.normalize("NFKC").toLowerCase().replace(/[\s_-]+/g, "");
  const aliases = new Map([
    ["openaicodex", "codex"], ["codexcli", "codex"], ["cursoride", "cursor"],
    ["claudecowork", "cowork"], ["通义千问代码", "qwen-code"], ["千问代码", "qwen-code"]
  ]);
  function clientQuery(value) {
    const raw = normalize(value);
    const name = raw.replace(/^mcpfor/, "").replace(/(?:接入指南|接入|配置|setup)$/, "")
      .replace(/mcp$/, "").replace(/桌面版?$/, "desktop").replace(/命令行版?$/, "cli");
    return name || raw;
  }
  // Keep the static links, including any setup choices applied by setup.js.
  const rows = [...guides.children, ...document.querySelectorAll(".clients a")].map(row => {
    const link = row.querySelector("a") || row;
    const url = new URL(link.href);
    const id = url.searchParams.get("client") || url.pathname.split("/").at(-2);
    return { row, link, name: normalize(link.textContent), id, normalizedId: normalize(id) };
  });

  // Match only a standalone command. Navigation always uses the existing guide links.
  function pastedCommand() {
    return /^(?:sandbase(?:\.cmd)?|npx(?:\.cmd)? -y @sandbaseai\/cli@latest)[ \t]+(catalog|connect|setup|doctor)[ \t]+--client(?:=|[ \t]+)([a-z0-9-]+)$/.exec(input.value.trim());
  }

  // Apply the runner only when the matching guide is opened. Never store the pasted text.
  for (const { row, id } of rows) {
    row.addEventListener("click", event => {
      const command = pastedCommand();
      if (!command || command[2] !== id || !event.target.closest("a")) return;
      try {
        if (command[0].startsWith("npx")) sessionStorage.setItem("sandbase.inspect.npx", "1");
        else sessionStorage.removeItem("sandbase.inspect.npx");
      } catch { /* Guide navigation also works without storage. */ }
    });
  }

  function verifyLink(row) {
    if (pastedCommand()?.[1] !== "doctor") return null;
    return row.hash === "#verify" ? row : row.querySelector('a[href$="#verify"]');
  }

  // Remove only shell hints added by this filter, preserving Windows setup links.
  const inferredWindows = new Set();
  function filter() {
    for (const link of inferredWindows) {
      const url = new URL(link.href);
      url.searchParams.delete("shell");
      link.href = url.href;
    }
    inferredWindows.clear();
    const command = pastedCommand();
    const query = clientQuery(input.value);
    const exact = command?.[2] || aliases.get(query);
    let count = 0;
    for (const { row, name, id, normalizedId } of rows) {
      row.hidden = exact ? id !== exact : !(name.includes(query) || normalizedId.includes(query));
      if (row.closest("[data-diagnostics]")) {
        row.hash = command?.[1] === "doctor" && !row.hidden ? "#verify" : "#connect";
      }
      if (!row.hidden && command && /^(?:npx|sandbase)\.cmd\s/.test(command[0])) {
        for (const link of row.matches("a") ? [row] : row.querySelectorAll("a")) {
          const url = new URL(link.href);
          if (url.searchParams.has("shell")) continue;
          url.searchParams.set("shell", "cmd");
          link.href = url.href;
          inferredWindows.add(link);
        }
      }
      if (!row.hidden) count++;
    }
    guides.hidden = document.getElementById("walkthroughs").hidden = !guides.querySelector("li:not([hidden])");
    for (const group of groups) {
      group.hidden = group.previousElementSibling.hidden = !group.querySelector("a:not([hidden])");
    }
    const nav = document.querySelector("main nav");
    nav.hidden = nav.nextElementSibling.hidden = Boolean(query);
    const noGroups = groups.every(group => group.hidden);
    more.hidden = noGroups;
    more.textContent = query ? (zh ? "接入命令" : "Setup commands") : moreTitle;
    more.nextElementSibling.hidden = noGroups || (Boolean(query) &&
      !rows.some(({ row, id }) => id === "iflow-cli" && !row.hidden));
    openGuide.hidden = count !== 1;
    if (count === 1) {
      const { row, link } = rows.find(({ row }) => !row.hidden);
      const name = link.textContent.trim();
      const verify = verifyLink(row);
      openGuide.textContent = verify
        ? (zh ? "查看 " + name + " 验证步骤" : "View " + name + " verification steps")
        : (zh ? "查看 " + name + " 接入步骤" : "Set up " + name);

    }
    status.textContent = !query ? "" : count
      ? (zh ? "找到 " + count + " 个客户端" : count + (count === 1 ? " client found" : " clients found"))
      : (zh ? "未找到客户端。请尝试更短的名称，或清除筛选。" : "No clients found. Try a shorter name or clear the filter.");
  }
  function clear() {
    input.value = "";
    filter();
    input.focus();
  }
  document.getElementById("client-clear").onclick = clear;
  input.addEventListener("input", filter);
  function openMatch() {
    const matches = rows.filter(({ row }) => !row.hidden);
    if (matches.length !== 1) return;
    const { row, link } = matches[0];
    (verifyLink(row) || link).click();
  }
  openGuide.onclick = openMatch;
  input.addEventListener("keydown", event => {
    if (event.isComposing) return;
    if (event.key === "Escape") clear();
    if (event.key === "Enter") openMatch();
  });
  window.addEventListener("pageshow", filter);
  filter();
  search.hidden = false;
})();
