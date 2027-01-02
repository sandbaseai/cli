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

  const providerGuides = new Map([
    ["codex", "codex"], ["claude", "claude-code"], ["gemini", "gemini-cli"],
    ["hermes", "hermes"], ["openclaw", "openclaw"]
  ]);

  // Match only a standalone command. Navigation always uses the existing guide links.
  function pastedCommand() {
    const preview = /^(?:sandbase(?:\.cmd)?|npx(?:\.cmd)? -y @sandbaseai\/cli@latest)[ \t]+llm[ \t]+([a-z0-9-]+)[ \t]+--dry-run$/.exec(input.value.trim());
    if (preview) {
      const id = providerGuides.get(preview[1]);
      return id ? [preview[0], "llm", id] : null;
    }
    const match = /^(?:sandbase(?:\.cmd)?|npx(?:\.cmd)? -y @sandbaseai\/cli@latest)[ \t]+(catalog|connect|setup|doctor|runs list)[ \t]+(?:(--dry-run)[ \t]+)?--client(?:=|[ \t]+)([a-z0-9-]+)(?:[ \t]+(--dry-run))?$/.exec(input.value.trim());
    if (!match) {
      // Only the offline catalog accepts display names, including shell-split words.
      const catalog = /^(?:sandbase(?:\.cmd)?|npx(?:\.cmd)? -y @sandbaseai\/cli@latest)[ \t]+catalog[ \t]+--client(?:=|[ \t]+)(["']?)([a-zA-Z0-9 ()-]+)\1$/.exec(input.value.trim());
      if (!catalog) return null;
      const label = catalog[2].toLowerCase();
      const matches = rows.filter(({ link, id }) => link.textContent.trim().toLowerCase() === label || id === catalog[2]);
      return matches.length === 1 ? [catalog[0], "catalog", matches[0].id] : null;
    }
    const [command, action, before, id, after] = match;
    if ((before && after) || ((before || after) && action !== "connect")) return null;
    return [command, action, id];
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

  // Match a public setup URL to a local row. Never navigate to the pasted URL.
  function selection() {
    const command = pastedCommand();
    if (command) return { id: command[2], preview: command[1] === "catalog" || (command[1] === "connect" && command[0].includes("--dry-run")),
      provider: command[1] === "llm", verify: command[1] === "doctor", interrupted: command[1] === "runs list",
      npx: command[0].startsWith("npx"), windows: /\.cmd\s/.test(command[0]) };
    const value = input.value.trim();
    if (!/^https:\/\//i.test(value) || /\s/.test(value)) return;
    let url;
    try { url = new URL(value); } catch { return; }
    if (url.origin !== "https://sandbaseai.github.io" || url.username || url.password) return;
    const path = /^\/cli\/(?:zh\/)?(?:guides\/([a-z0-9-]+)\/?)?$/.exec(url.pathname);
    if (!path) return;
    const ids = url.searchParams.getAll("client");
    if (ids.length !== (path[1] ? 0 : 1)) return;
    const id = path[1] || ids[0];
    if (!rows.some(item => item.id === id && (!path[1] || guides.contains(item.row)))) return;
    const shells = url.searchParams.getAll("shell");
    return { id, preview: url.hash === "#client-preview", verify: url.hash === "#verify", missing: url.hash === "#missing-tools",
      provider: url.hash === "#model-provider" && [...providerGuides.values()].includes(id),
      interrupted: url.hash === "#interrupted-run",
      npx: url.searchParams.getAll("runner").length === 1 && url.searchParams.get("runner") === "npx",
      windows: shells.length === 1 && shells[0] === "cmd" };
  }

  function sectionLink(row, match) {
    if (match?.interrupted) return row.querySelector('a[href$="#interrupted-run"]');
    if (match?.missing) return row.querySelector('a[href$="#missing-tools"]');
    if (!match?.verify) return null;
    return row.hash === "#verify" ? row : row.querySelector('a[href$="#verify"]');
  }

  // Restore the original links when the query changes, including any existing shell choice.
  const inferredLinks = new Map();
  function filter() {
    for (const [link, href] of inferredLinks) link.href = href;
    inferredLinks.clear();
    const match = selection();
    const query = clientQuery(input.value);
    const exact = match?.id || aliases.get(query);
    let count = 0;
    for (const { row, link: primary, name, id, normalizedId } of rows) {
      row.hidden = exact ? id !== exact : !(name.includes(query) || normalizedId.includes(query));
      if (row.closest("[data-diagnostics]")) {
        row.hash = match?.verify && !row.hidden ? "#verify" : "#connect";
      }
      if (!row.hidden && (match?.windows || match?.npx || match?.provider || match?.preview)) {
        for (const link of row.matches("a") ? [row] : row.querySelectorAll("a")) {
          const url = new URL(link.href);
          inferredLinks.set(link, link.href);
          if (match.preview && link === primary) url.hash = "client-preview";
          if (match.provider && link === primary) url.hash = "model-provider";
          if (match.windows) url.searchParams.set("shell", "cmd");
          if (match.npx) url.searchParams.set("runner", "npx");
          link.href = url.href;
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
      const section = sectionLink(row, match);
      openGuide.textContent = match?.preview
        ? (zh ? "预览 " + name + " 接入步骤" : "Preview setup for " + name)
        : match?.provider
        ? (zh ? "预览 " + name + " 模型配置" : "Preview model setup for " + name)
        : section && match.interrupted
        ? (zh ? "查看 " + name + " 中断任务的查询步骤" : "Check interrupted runs for " + name)
        : section && match.missing
        ? (zh ? "排查 " + name + " 工具缺失" : "Find missing tools in " + name)
        : section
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
    (sectionLink(row, selection()) || link).click();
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
