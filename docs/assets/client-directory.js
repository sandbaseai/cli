(() => {
  const zh = document.documentElement.lang.startsWith("zh");
  const search = document.getElementById("client-search");
  const input = document.getElementById("client-query");
  const status = document.getElementById("client-count");
  const guides = document.querySelector(".walkthroughs");
  const groups = [...document.querySelectorAll(".clients")];
  const more = document.getElementById("more");
  const moreTitle = more.textContent;
  const normalize = value => value.normalize("NFKC").toLowerCase().replace(/[\s_-]+/g, "");
  // Keep the static links, including any setup choices applied by setup.js.
  const rows = [...guides.children, ...document.querySelectorAll(".clients a")].map(row => {
    const link = row.querySelector("a") || row;
    const url = new URL(link.href);
    const id = url.searchParams.get("client") || url.pathname.split("/").at(-2);
    return { row, link, name: normalize(link.textContent), id: normalize(id) };
  });

  function filter() {
    const query = normalize(input.value);
    let count = 0;
    for (const { row, name, id } of rows) {
      row.hidden = !(name.includes(query) || id.includes(query));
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
      !rows.some(({ row, id }) => id === "iflowcli" && !row.hidden));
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
  input.addEventListener("keydown", event => {
    if (event.isComposing) return;
    if (event.key === "Escape") clear();
    if (event.key === "Enter") {
      const matches = rows.filter(({ row }) => !row.hidden);
      if (matches.length === 1) matches[0].link.click();
    }
  });
  window.addEventListener("pageshow", filter);
  filter();
  search.hidden = false;
})();
