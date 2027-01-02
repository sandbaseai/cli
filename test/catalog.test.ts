import test from "node:test";
import assert from "node:assert/strict";
import { catalogRunner, clientCatalog, readableCatalog, stableCatalog } from "../src/catalog.js";
import { configPath } from "../src/paths.js";
import { clients } from "../src/types.js";

test("catalog is the stable unique 27-client authority with 19/5/2/1 delivery classes", () => {
  assert.equal(clientCatalog.length, 27);
  assert.equal(new Set(clientCatalog.map(entry => entry.id)).size, 27);
  assert.deepEqual(clients, clientCatalog.map(entry => entry.id));
  assert.deepEqual(Object.fromEntries(["adapter", "prompt", "desktop_import", "remote_workspace"].map(delivery => [delivery, clientCatalog.filter(entry => entry.delivery === delivery).length])), { adapter: 19, prompt: 5, desktop_import: 2, remote_workspace: 1 });
  const chatgpt=clientCatalog.find(entry=>entry.id==="chatgpt")!;
  assert.deepEqual({auto:chatgpt.autoEligible,auth:chatgpt.localAuthorization,install:chatgpt.installScriptEligible},{auto:false,auth:true,install:true});
  assert.deepEqual(JSON.parse(stableCatalog()).clients, clientCatalog);
});

test("installation copy blocks stop before optional client checks", async () => {
  const { readFile } = await import("node:fs/promises");
  for (const lang of ["", "zh/"]) {
    const home = await readFile("docs/" + lang + "index.html", "utf8");
    const install = home.split('<section id="install"')[1]!;
    const commands = install.match(/<pre class="command install-commands">([\s\S]*?)<\/pre>/)?.[1];
    assert.equal(commands, "<code>npm install -g @sandbaseai/cli@latest</code><span class=\"install-join\"> &amp;&amp;</span>\n<code>sandbase --version</code><span class=\"install-end\"></span>");
    const upgrade = install.split('id="upgrade">')[1]!.split("</details>")[0]!;
    assert.deepEqual([...upgrade.matchAll(/<h3>([^<]+)<\/h3>\s*<pre class="command" data-copy=/g)].map(match => match[1]),
      ["macOS / Linux", "Windows PowerShell", "Homebrew"]);
    const brew = upgrade.split("brew update &amp;&amp; ")[1]!.split("</code>")[0]!;
    assert.deepEqual(brew.split(" &amp;&amp;\n"), [
      "brew upgrade sandbaseai/tap/sandbaseai-cli",
      "sandbase_prefix=$(brew --prefix sandbaseai/tap/sandbaseai-cli)",
      '"$sandbase_prefix/bin/sandbase" --version',
      "sandbase --version",
    ]);
    for (const command of ["type -a sandbase", "Get-Command sandbase.cmd -All", "brew upgrade sandbaseai/tap/sandbaseai-cli"]) {
      assert.ok(upgrade.includes(command));
    }
    const checks = install.split('id="compat">')[1]!.split("</details>")[0]!;
    assert.deepEqual([...checks.matchAll(/data-copy="[^"]+"><code>([^<]+)/g)].map(m => m[1]),
      ["sandbase catalog", "sandbase catalog --json", "npx -y @sandbaseai/cli@latest catalog --json",
        "npx --registry=https://registry.npmjs.org -y @sandbaseai/cli@latest catalog --json"]);
    const windows = await readFile("docs/" + lang + "windows/index.html", "utf8");
    assert.equal(windows.split("<span><span>--registry=</span>https://registry.npmjs.org</span>").length - 1, 2);
    const plain = windows.replaceAll("<span>", "").replaceAll("</span>", "");
    assert.ok(plain.includes("npx.cmd --registry=https://registry.npmjs.org -y @sandbaseai/cli@latest --version</code></pre>"));
    assert.ok(windows.includes("sandbase.cmd --version</code></pre>"));
    assert.ok(windows.includes("<code>sandbase.cmd catalog --json</code></pre>"));
    const trial = windows.split('id="try">')[1]!.split('<h2')[0]!;
    assert.ok(trial.includes('data-model-link href="../?shell=cmd&amp;runner=npx#connect"'));
    assert.ok(windows.includes(lang ? "first-client.zh-CN.md#npm-镜像-e404" : "first-client.md#npm-mirror-e404"));
    assert.ok(windows.includes('href="../?shell=cmd#connect"'));
    assert.ok(windows.includes('data-model-link href="../api-key/?shell=cmd#powershell"'));
    for (const section of ["try", "install", "registry", "archive", "path"]) {
      assert.ok(windows.includes('href="#' + section + '"'));
      assert.ok(windows.includes('<h2 id="' + section + '">'));
    }
  }
});

test("Windows CI runs the same guarded command that the installation pages copy", async () => {
  const { readFile } = await import("node:fs/promises");
  const { runInNewContext } = await import("node:vm");
  const page = await readFile("docs/index.html", "utf8");
  const block = page.split('<pre class="command install-commands">')[1]!.split("</pre>")[0]!;
  const codes = [...block.matchAll(/<code>([^<]+)<\/code>/g)].map(m => ({ textContent: m[1] }));
  const end = { textContent: "" };
  const join = { textContent: " &&", parentElement: { querySelector: () => end } };
  const document = {
    documentElement: { lang: "en" },
    querySelector: () => null,
    querySelectorAll: (selector: string) => selector === ".install-commands .install-join" ? [join]
      : selector.includes(".install-commands code") ? codes : [],
    getElementById: () => null,
  };
  const location = new URL("https://example.org/?shell=cmd");
  const script = await readFile("docs/assets/setup.js", "utf8");
  runInNewContext(script, { document, location, URL, URLSearchParams, window: { addEventListener() {} } });
  const copied = codes[0]!.textContent + join.textContent + "\n" + codes[1]!.textContent + end.textContent;
  const windows = await readFile("scripts/test-windows-install.ps1", "utf8");
  assert.equal(windows.replaceAll("\r\n", "\n").split("$installAndCheck = {\n")[1]!.split("\n}")[0], copied);
});

test("localized README setup links cover the client catalog by delivery method", async () => {
  const { readFile, readdir } = await import("node:fs/promises");
  const files = (await readdir(".")).filter(file => /^README(?:\.[\w-]+)?\.md$/.test(file));
  assert.ok(files.includes("README.md") && files.includes("README.zh-CN.md"));
  for (const file of files) {
    const text = await readFile(file, "utf8");
    assert.ok(!text.includes("[--client <name>]"), file);
    const referenceRows = [...text.matchAll(/^\| [^|]+ \| `(sandbase (?:catalog --json|(?:connect|doctor|unregister) --client codex))` \|$/gm)];
    assert.deepEqual(referenceRows.map(match => match[1]), [
      "sandbase catalog --json", "sandbase connect --client codex",
      "sandbase doctor --client codex", "sandbase unregister --client codex",
    ], file);
    const block = text.split("<!-- client-catalog -->")[1]?.split("<!-- /client-catalog -->")[0];
    assert.ok(block, file);
    const lines = block.split("\n").filter(line => line.startsWith("- **"));
    const groups = ["adapter", "prompt", "desktop_import", "remote_workspace"];
    assert.equal(lines.length, groups.length, file);
    const base = "https://sandbaseai.github.io/cli/" + (file === "README.zh-CN.md" ? "zh/" : "");
    assert.ok(text.includes(base + "guides/minimax-code/"), file);
    const miniMaxExample = file !== "README.md" && file !== "README.zh-CN.md";
    if (miniMaxExample) {
      assert.ok(text.includes(base + "windows/?client=minimax-code#try"), file);
      const check = text.indexOf(base + "guides/minimax-code/#verify");
      assert.ok(check > text.indexOf("sandbase connect --client minimax-code"), file);
      assert.ok(text.indexOf("sandbase doctor --client minimax-code", check) > check, file);
    }
    const installAt = text.indexOf("```sh\nnpm install -g");
    const beforeInstall = text.slice(0, installAt);
    assert.ok(beforeInstall.includes(base + "windows/?client=" + (miniMaxExample ? "minimax-code" : "codex") + "#install"), file);
    assert.ok(beforeInstall.includes("Node.js 20") && beforeInstall.includes("node --version"), file);
    const recovery = miniMaxExample ? "?client=minimax-code#resume" : "#resume";
    assert.ok(text.includes(base + "windows/") && text.includes(base + recovery), file);
    const setup = text.slice(installAt);
    const commands = [...setup.matchAll(/```sh\n([\s\S]*?)\n```/g)].slice(0, 5).map(match => match[1]);
    assert.deepEqual(commands, [
      "npm install -g @sandbaseai/cli@latest &&\nsandbase --version",
      "brew install sandbaseai/tap/sandbaseai-cli &&\nsandbase --version",
      "sandbase catalog --client minimax-code",
      "sandbase connect --client minimax-code",
      "sandbase connect"
    ], file);
    assert.ok(setup.split("sandbase connect")[0]!.includes(base + "#connect"), file);
    for (const [i, method] of groups.entries()) {
      const clients = clientCatalog.filter(entry => entry.delivery === method);
      const line = lines[i]!;
      assert.ok(line.includes("(" + clients.length + ")**"), file);
      const links = [...line.matchAll(/\[([^\]]+)\]\(([^)]+)\)/g)].map(match => match.slice(1));
      assert.deepEqual(links, clients.map(c => [c.label, base + "?client=" + c.id + "#connect"]), file);
    }
  }
});

test("both setup pages offer the catalog's exact client IDs and delivery methods", async () => {
  const { readFile } = await import("node:fs/promises");
  for (const path of ["docs/index.html", "docs/zh/index.html"]) {
    const html = await readFile(path, "utf8");
    const options = [...html.matchAll(/<option value="([^"]+)" data-delivery="([^"]+)">([^<]+)<\/option>/g)];
    assert.deepEqual(options.map(match => match.slice(1)), clientCatalog.map(c => [c.id, c.delivery, c.label]));
    const count = clientCatalog.length + (path.includes("/zh/") ? " 个 AI 客户端" : " AI clients");
    assert.ok(html.match(/<meta name="description" content="([^"]+)"/)?.[1]?.includes(count));
    const groups = [...html.matchAll(/<optgroup label="([^"]+)">([\s\S]*?)<\/optgroup>/g)];
    const methods = [...new Set(clientCatalog.map(c => c.delivery))];
    assert.equal(new Set(groups.map(group => group[1])).size, methods.length);
    assert.deepEqual(groups.map(group => [...group[2]!.matchAll(/data-delivery="([^"]+)"/g)].map(m => m[1])),
      methods.map(method => clientCatalog.filter(c => c.delivery === method).map(c => c.delivery)));
    const fallback = html.split('<details id="client-fallback">')[1]?.split("</ul>")[0] ?? "";
    const previews = [...fallback.matchAll(/<p id="config-([\w-]+)">(.*?)<\/p><code>sandbase connect --client ([\w-]+)</g)];
    assert.deepEqual(previews.map(m => m[1]), clientCatalog.filter(c => c.delivery === "adapter").map(c => c.id));
    for (const [, id, note, commandId] of previews) {
      assert.equal(id, commandId);
      if (id === "openclaw" || id === "iflow-cli") {
        assert.doesNotMatch(note!, /~\//);
      } else {
        const target = configPath(id!, { HOME: "~" }).replaceAll("\\", "/");
        assert.ok(note!.includes("<code>" + target + "</code>"), id);
      }
    }
    for (const action of ["connect", "doctor"]) {
      const expected = clientCatalog.filter(c => action === "connect" || c.delivery === "adapter");
      const commands = [...fallback.matchAll(new RegExp("sandbase " + action + " --client ([a-z0-9-]+)<", "g"))];
      assert.deepEqual(commands.map(m => m[1]), expected.map(c => c.id));
    }
    assert.doesNotMatch(html, /cli#quick-start/);
  }
});

test("client setup notes follow configuration overrides in resolver order", async () => {
  const { readFile } = await import("node:fs/promises");
  const overrides = [
    ["codex", "CODEX_HOME", "/config.toml"],
    ["hermes", "HERMES_HOME", "/config.yaml"],
    ["kimi-cli", "KIMI_SHARE_DIR", "/mcp.json"],
    ["kiro-cli", "KIRO_HOME", "/settings/mcp.json"],
    ["minimax-code", "MINIMAX_DATA_DIR", "/mcp.json"],
    ["minimax-code", "MAVIS_DATA_DIR", "/mcp.json"],
    ["crush", "CRUSH_GLOBAL_CONFIG", ""],
    ["opencode", "OPENCODE_CONFIG", ""],
  ] as const;
  for (const locale of ["", "zh/"]) {
    const html = await readFile("docs/" + locale + "index.html", "utf8");
    for (const [id, key, suffix] of overrides) {
      const note = html.split(`<p id="config-${id}">`)[1]!.split("</p>")[0]!;
      assert.ok(note.includes(`<code>${key}</code>`), id);
      assert.equal(configPath(id, { [key]: "custom" }).replaceAll("\\", "/"), "custom" + suffix);
      if (suffix) assert.ok(note.includes(suffix.slice(1)));
      if (id === "minimax-code") assert.ok(note.indexOf("MINIMAX_DATA_DIR") < note.indexOf("MAVIS_DATA_DIR"));
    }
  }
  assert.equal(configPath("minimax-code", { MINIMAX_DATA_DIR: "first", MAVIS_DATA_DIR: "second" })
    .replaceAll("\\", "/"), "first/mcp.json");
});

test("the bundled Skill lists exactly the supported client IDs", async () => {
  const { readFile } = await import("node:fs/promises");
  const skill = await readFile("skills/sandbase/SKILL.md", "utf8");
  const ids = skill.match(/Client ids: (.+?)\./)?.[1];
  assert.ok(ids);
  assert.deepEqual(ids.split(", ").map(id => id.replaceAll("`", "")).sort(), [...clients].sort());
});

test("both recovery guides pin the same archive and verify it before local installation", async () => {
  const { readFile } = await import("node:fs/promises");
  let previous: string[] | undefined;
  for (const path of ["docs/index.html", "docs/zh/index.html"]) {
    const page = await readFile(path, "utf8");
    assert.ok(page.includes("npm install -g @sandbaseai/cli@latest"));
    const version = page.match(/releases\/tag\/v(\d+\.\d+\.\d+)/)?.[1];
    assert.ok(version);
    const archive = `sandbaseai-cli-${version}.tgz`;
    const recovery = page.split('<details id="resume">')[1]!.split("</details>")[0]!;
    const commands = [...recovery.matchAll(/<pre [^>]*data-copy="[^"]*"><code>(.*?)<\/code>/gs)].map(m => m[1]!);
    assert.equal(commands.length, 5);
    assert.ok(recovery.includes('id="verify-archive"'));
    const npmPath = recovery.split('class="registry-path">')[1]!.split("</div>")[0]!;
    assert.match(npmPath, /<\/pre>\s*<a [^>]*href="#verify-archive">[^<]*E404[^<]*GitHub/);
    assert.equal(recovery.match(/type="radio" name="recovery"/g)?.length, 2);
    assert.ok(recovery.includes('href="#connect"'));
    const archivePath = recovery.split('class="archive-path">')[1]!;
    assert.ok(archivePath.includes('id="archive-npm" type="checkbox" autocomplete="off"'));
    assert.ok(archivePath.includes('id="archive-install"'));
    assert.equal(archivePath.match(/<h3>/g)?.length, 3);
    assert.equal(archivePath.match(/<pre /g)?.length, 4);
    // The npm tarball is built before its matching GitHub archive is available.
    const lang = path.includes("/zh/") ? "zh/" : "";
    const languages = lang ? [".zh-CN"] : ["", ".de", ".es", ".fr", ".ja", ".ko", ".pt-BR"];
    for (const suffix of languages) {
      const readme = await readFile("README" + suffix + ".md", "utf8");
      assert.ok(readme.includes("https://sandbaseai.github.io/cli/" + lang + "#verify-archive)"));
      assert.doesNotMatch(readme, /^V=\d+\.\d+\.\d+/m);
    }
    assert.ok((await readFile("llms-install.md", "utf8")).includes("releases/tag/v" + version + ")"));
    const [mirror, download, alternative, install, session] = commands as [string, string, string, string, string];
    assert.ok(mirror.startsWith('npm install --prefix "$HOME/.sandbase/cli" --registry=https://registry.npmjs.org @sandbaseai/cli@latest &amp;&amp;'));
    assert.ok(mirror.includes('export PATH="$HOME/.sandbase/cli/node_modules/.bin:$PATH" &amp;&amp;'));
    assert.ok(mirror.endsWith("sandbase --version"));
    assert.equal(alternative, `npm pack @sandbaseai/cli@${version} --ignore-scripts --registry=https://registry.npmjs.org --silent`);
    assert.ok(download.includes("-C -") && download.endsWith(`/v${version}/${archive}`));
    assert.ok(install.includes(`readFileSync("${archive}")`));
    assert.match(install, /digest\("hex"\) !== "[a-f0-9]{64}".* &amp;&amp;\nnpm install --prefix/);
    assert.ok(install.includes(`./${archive} &amp;&amp;`));
    assert.ok(session.includes('export PATH="$HOME/.sandbase/cli/node_modules/.bin:$PATH"'));
    if (previous) assert.deepEqual(commands, previous);
    previous = commands;
  }
});

const guideProviders = new Map([["codex", "codex"], ["claude-code", "claude"], ["gemini-cli", "gemini"],
  ["openclaw", "openclaw"], ["hermes", "hermes"]]);

test("client guides are discoverable and include targeted setup and diagnosis", async () => {
  const { readFile } = await import("node:fs/promises");
  for (const id of ["codex", "claude-code", "cursor", "minimax-code", "rovo", "hermes", "openclaw", "gemini-cli"]) {
    const path = "guides/" + id + "/";
    const guide = await readFile("docs/" + path + "index.html", "utf8");
    assert.equal(guide.match(/data-copy=/g)?.length, guideProviders.has(id) ? 8 : 7);
    assert.ok(guide.includes("../../assets/setup.js"));
    assert.equal(guide.match(/offline-catalog\.md/g)?.length, 1);
    assert.ok(guide.includes('rel="canonical" href="https://sandbaseai.github.io/cli/' + path + '"'));
    for (const action of ["connect", "doctor"]) assert.ok(guide.includes("sandbase " + action + " --client " + id));
    for (const page of ["index.html", "zh/index.html", "sitemap.xml", "llms.txt"]) {
      assert.ok((await readFile("docs/" + page, "utf8")).includes(path), page + " missing " + id);
    }
  }
});

test("free model guides expose offline checks in both languages", async () => {
  const { readFile } = await import("node:fs/promises");
  for (const lang of ["", "zh/"]) {
    const path = lang + "free-models/";
    const guide = await readFile("docs/" + path + "index.html", "utf8");
    assert.ok(guide.includes('rel="canonical" href="https://sandbaseai.github.io/cli/' + path + '"'));
    const browser = guide.indexOf('href="../catalog/#filters=q=deepseek&amp;type=llm&amp;free=1"');
    assert.ok(browser >= 0 && browser < guide.indexOf("main.zip"));
    assert.ok(guide.includes("--free-only --type llm --search deepseek"));
    for (const suffix of ["-1214", ""]) {
      const model = "deepseek/deepseek-v4.1-flash" + suffix + ":free";
      const section = guide.split('<h3 id="flash' + suffix + '">')[1]?.split(/<h[23]/)[0];
      assert.ok(section?.includes('href="#offline"'));
      assert.ok(section?.includes("check_free_chat.py --model " + model + "</code>"));
      const file = lang ? "free-chat.zh-CN.md" : "free-chat.md";
      assert.ok(guide.includes(file + "#flash" + suffix + '"'));
      assert.ok(guide.includes("../?model=" + encodeURIComponent(model) + "#inspect"));
    }
    assert.ok(guide.includes("check_free_chat.py --check-key</code>"));
    for (const source of ["-", "report.json"]) {
      const section = guide.split('id="http-402">')[1]?.split("<h3")[0];
      assert.ok(section?.includes("check_free_chat.py --support-report " + source + "</code>"));
    }
    const eligibility = guide.split('id="http-402">')[1]!.split('id="trace-reader"')[0]!;
    for (const phrase of ['href="#http-429"', "<code>:free</code>", lang ? "零余额" : "zero balance",
      lang ? "付费模型" : "paid model", lang ? "无需先充值" : "without topping up"]) {
      assert.ok(eligibility.includes(phrase), phrase);
    }
    assert.ok(guide.includes("sandbaseai/sandbase/issues/3\""));
    assert.ok(guide.includes("sandbaseai/sandbase/issues/new?template=free-model.yml"));
    assert.ok(guide.includes("<code>utc</code>") && guide.includes("<code>request_id</code>"));
    assert.ok(!guide.includes("--send"));
    const imageHelp = guide.split('id="free-image" hidden>')[1]!.split("</div>")[0]!;
    assert.ok(imageHelp.includes("<code data-windows-launcher>sandbase runs get -r RUN_ID</code>"));
    assert.ok(imageHelp.includes("<code data-windows-launcher>sandbase runs list --model sandbase/upscale-image-air:free</code>"));
    for (const id of ["http-401", "http-402", "http-429", "http-503", "reply"]) {
      assert.ok(guide.includes('href="#' + id + '"'));
      assert.ok(guide.includes('id="' + id + '"'));
    }
    assert.ok(guide.includes("deepseek%2Fdeepseek-v4.1-flash%3Afree#inspect"));
    assert.ok((await readFile("docs/" + lang + "index.html", "utf8")).includes('href="free-models/"'));
    assert.ok((await readFile("docs/sitemap.xml", "utf8")).includes("/cli/" + path));
  }
});

test("localized guides preserve the selected client and language during recovery", async () => {
  const { readFile } = await import("node:fs/promises");
  for (const id of ["codex", "claude-code", "cursor", "minimax-code", "rovo", "hermes", "openclaw", "gemini-cli"]) {
    const path = "guides/" + id + "/";
    for (const lang of ["", "zh/"]) {
      const page = await readFile("docs/" + lang + path + "index.html", "utf8");
      const home = await readFile("docs/" + lang + "index.html", "utf8");
      const setup = page.split('id="compatibility">')[1]!.split('id="sign-in">')[0]!;
      assert.ok(setup.includes('id="guide-npx"'), path);
      const commands = [...setup.matchAll(/<pre(?: class="install-commands")? data-copy="[^"]+">([\s\S]*?)<\/pre>/g)].map(m => m[1]);
      const provider = guideProviders.get(id);
      assert.equal(setup.includes('id="model-provider"'), Boolean(provider), path);
      assert.deepEqual(commands, [
        '<code>npm install -g @sandbaseai/cli@latest</code><span class="install-join"> &amp;&amp;</span>\n<code class="version-check">sandbase --version</code><span class="install-end"></span>',
        `<code>sandbase catalog --client ${id}</code>`,
        ...(provider ? [`<code>sandbase llm ${provider} --dry-run</code>`] : []),
      ], id);
      const optional = setup.split('<details class="compat" id="client-preview">')[1]!.split("</details>")[0]!;
      assert.ok(optional.includes("v0.3.30"));
      assert.ok(page.includes('data-search-context="' + id + '" href="../../search/#snapshot"'));
      assert.ok(page.includes('data-search-context="' + id + '" href="../../catalog/"'));
      assert.equal(page.split('href="../../catalog/"').length, 2);
      assert.ok(optional.includes('"id": "' + id + '"') && optional.includes("sandbase catalog --json"));
      assert.ok(setup.includes('data-model-link href="../../windows/?client=' + id + '"'));
      assert.ok(page.includes('data-model-link href="../../api-key/?client=' + id + '#http-401"'));
      assert.ok(page.includes('id="free-help" data-model-link href="../../free-models/?client=' + id + '#http-402"'));
      for (const section of ["sign-in", "verify"]) assert.ok(page.includes('id="' + section + '"'));
      assert.ok(page.includes('data-model-link href="../../api-quota/?client=' + id + '#http-503"'));
      assert.ok(home.includes('href="' + path + '"'));
      assert.ok(page.includes('href="../../?client=' + id + '#resume"'));
      assert.ok(page.includes('rel="canonical" href="https://sandbaseai.github.io/cli/' + lang + path + '"'));
      for (const [code, prefix] of [["en", ""], ["zh-CN", "zh/"]]) {
        assert.ok(page.includes('hreflang="' + code + '" href="https://sandbaseai.github.io/cli/' + prefix + path + '"'));
      }
      for (const action of ["connect", "doctor", "setup"]) assert.ok(page.includes("sandbase " + action + " --client " + id));
    }
  }
});

test("input previews include a usable fallback and offline inspection command", async () => {
  const { readFile } = await import("node:fs/promises");
  for (const lang of ["", "zh/"]) {
    const page = await readFile("docs/" + lang + "index.html", "utf8");
    const sample = page.match(/id="query-json"><code>([^<]+)<\/code>/)?.[1];
    assert.ok(sample);
    assert.deepEqual(JSON.parse(sample), { query: "OpenAI Codex documentation" });
    assert.equal(page.match(/<textarea id="query-input"[^>]*>([^<]*)<\/textarea>/)?.[1], JSON.parse(sample).query);
    assert.ok(page.includes('id="query-reset"'));
    assert.ok(page.includes("import_catalog.py --show sandbase_exa_search --json"));
    for (const id of ["codex", "cursor", "claude-code", "minimax-code", "rovo", "hermes", "openclaw", "gemini-cli"]) {
      const guide = await readFile("docs/" + lang + "guides/" + id + "/index.html", "utf8");
      assert.ok(guide.includes("?client=" + id + "#preview"));
      assert.ok(guide.includes('href="#interrupted-run"'));
      const recovery = guide.split('<h2 id="interrupted-run">')[1]!.split("<h2")[0]!;
      const commands = [...recovery.matchAll(/<pre data-copy="[^"]+"><code>([^<]+)<\/code><\/pre>/g)];
      assert.deepEqual(commands.map(match => match[1]), [
        `sandbase runs list --client ${id}`, `sandbase runs get RUN_ID --client ${id} -w`,
      ]);
      assert.ok(recovery.includes("<code>RUN_ID</code>"));
      assert.ok(guide.includes("<code>SANDBASE_API_KEY</code>"));
      assert.ok(guide.split("<footer>")[1]?.includes("?client=" + id + "#connect"));
      if (id === "gemini-cli") {
        for (const probe of ["gemini --version", "gemini mcp list", "gemini mcp add --help", "gemini mcp remove --help"]) {
          assert.ok(guide.includes(probe));
        }
        assert.ok(!guide.includes("cursor"));
      }
    }
  }
});

test("both landing pages keep the requested model separate from the Exa walkthrough", async () => {
  const { readFile } = await import("node:fs/promises");
  for (const path of ["docs/index.html", "docs/zh/index.html"]) {
    const html = await readFile(path, "utf8");
    assert.ok(html.includes('assets/install.css'));
    assert.ok(html.includes('id="install-return" href="#inspect" hidden'));
    assert.ok(html.includes('class="install-next" href="#connect"'));
    assert.ok(html.indexOf('class="install-next"') < html.indexOf('id="install-return"'));
    assert.ok(html.includes('<details class="compat" id="install-help">'));
    const panel = html.split('id="connect" tabindex="-1">')[1]?.split('id="client-picker"')[0];
    assert.ok(panel?.includes('href="#install"'));
    assert.ok(html.indexOf('class="help-row"') > html.indexOf('id="install"'));
    assert.ok(html.indexOf('class="guide-links"') > html.indexOf('id="steps"'));
    assert.ok(html.indexOf('class="guide-links"') < html.indexOf('id="inspect"'));
    assert.ok(html.includes('<div id="model-check">'));
    const manual = html.split('<div id="model-check">')[1]?.split('<details class="example">')[0] ?? "";
    assert.ok(manual.includes('id="model-placeholder"'));
    assert.ok(manual.includes('id="inspect-npx" type="checkbox"'));
    assert.ok(manual.includes('<label for="model-id">'));
    assert.ok(manual.includes('<textarea id="model-id"'));
    assert.ok(manual.includes('id="model-error" role="status"'));
    for (const target of ["#install", "#connect", "api-key/#format"]) {
      assert.ok(manual.includes('href="' + target + '"'));
    }
    assert.ok(manual.includes("<code>sandbase inspect MODEL_ID</code>"));
    assert.ok(manual.includes("<code>python3 examples/python/import_catalog.py --show MODEL_ID --json</code>"));
    assert.match(manual, /sandbaseai\/sandbase\/archive\/refs\/heads\/main.zip.*sandbase-main.*Python 3\.9\+/);
    assert.ok(!manual.includes("exa/search"));
    assert.ok(html.indexOf('id="offline-command"') > html.indexOf('id="model-command"'));
    assert.ok(html.indexOf('id="offline-command"') < html.indexOf('id="preview"'));
    assert.ok(html.indexOf('id="model-command"') > html.indexOf('id="inspect"'));
    assert.ok(html.indexOf('id="model-command"') < html.indexOf('id="preview"'));
  }
});

test("guide error links retain shell and client without sending paid IDs to free help", async () => {
  const { readFile } = await import("node:fs/promises");
  const { runInNewContext } = await import("node:vm");
  const script = await readFile("docs/assets/setup.js", "utf8");
  for (const model of ["demo/chat:free", "demo/chat:free-preview", "exa/search"]) {
    const location = new URL("https://example.org/guides/codex/?shell=cmd&extra=private&model=" + model);
    const free = Object.assign(new URL("../../free-models/?client=codex#http-402", location), { id: "free-help" });
    const key = new URL("../../api-key/?client=codex#http-401", location);
    const document = {
      documentElement: { lang: "en" }, querySelector: () => null,
      querySelectorAll: (s: string) => s === "a[data-model-link]" ? [free, key] : []
    };
    runInNewContext(script, { document, location, URL, URLSearchParams });
    assert.equal(key.searchParams.get("model"), model);
    assert.equal(free.searchParams.get("model"), model.endsWith(":free") ? model : null);
    for (const link of [free, key]) {
      assert.equal(link.searchParams.get("client"), "codex");
      assert.equal(link.searchParams.get("shell"), "cmd");
      assert.equal(link.searchParams.has("extra"), false);
    }
  }
});

test("image run lookups retain only one recognized client", async () => {
  const { readFile } = await import("node:fs/promises");
  const { runInNewContext } = await import("node:vm");
  const script = await readFile("docs/assets/setup.js", "utf8");
  for (const value of [...clients, "unknown", "--help", "codex&client=cursor"]) {
    const location = new URL("https://example.org/free-models/?model=sandbase%2Fupscale-image-air%3Afree&client=" + value);
    const commands = ["get -r RUN_ID", "list --model sandbase/upscale-image-air:free"].map(args => ({ textContent: "sandbase runs " + args }));
    const nodes: Record<string, unknown> = {
      "#free-lookup": { querySelector: () => ({}) }, "#free-options": {}, "#free-image": {}, "#free-chat": {}
    };
    const document = {
      documentElement: { lang: "en" },
      querySelector: (s: string) => nodes[s],
      querySelectorAll: (s: string) => s === "#free-image code[data-windows-launcher]" ? commands : []
    };
    runInNewContext(script, { document, location, URL, URLSearchParams });
    const suffix = clients.some(id => id === value) ? " --client " + value : "";
    assert.equal(commands[0]!.textContent, "sandbase runs get -r RUN_ID" + suffix);
    assert.equal(commands[1]!.textContent, "sandbase runs list --model sandbase/upscale-image-air:free" + suffix);
  }
});

test("402 guidance only preselects one exact free ID and keeps it across languages", async () => {
  const { readFile } = await import("node:fs/promises");
  const { runInNewContext } = await import("node:vm");
  const script = await readFile("docs/assets/setup.js", "utf8");
  for (const id of ["sandbase/upscale-image-air:free", "demo/a:free", "demo/a", "demo/a:free-preview", "demo/../a:free", "a/b:free&model=c/d:free"]) {
    const location = new URL("https://example.org/free-models/?model=" + id + "&lang=go&extra=private&client=codex&shell=cmd#http-402");
    const code = { textContent: "" };
    const panel = { hidden: true, querySelector: () => code };
    const options = { hidden: false };
    const imageHelp = { hidden: true };
    const chatHelp = { hidden: false };
    const alternate = new URL("../zh/free-models/", location);
    const inspect = new URL("../#inspect", location);
    const snapshot = Object.assign(new URL("../catalog/#filters=free=1", location), { id: "free-snapshot" });
    const fixed = Object.assign(new URL("../?model=demo/other:free#inspect", location), { dataset: { fixedModel: "" } });
    const nodes: Record<string, unknown> = {
      "#free-lookup": panel, "#free-options": options, "#free-image": imageHelp, "#free-chat": chatHelp, "header a[lang]": alternate
    };
    const document = {
      documentElement: { lang: "en" },
      querySelector: (s: string) => nodes[s],
      querySelectorAll: (s: string) => s === "a[data-model-link]" ? [alternate, inspect, fixed, snapshot] : [],
      getElementById: () => ({ matches: () => true })
    };
    runInNewContext(script, { document, location, URL, URLSearchParams, window: { addEventListener() {} } });
    const image = id === "sandbase/upscale-image-air:free";
    assert.equal(imageHelp.hidden, !image);
    assert.equal(chatHelp.hidden, image);
    const valid = image || id === "demo/a:free";
    const filters = new URLSearchParams(snapshot.hash.slice("#filters=".length));
    assert.equal(filters.get("q"), valid ? id : null);
    assert.equal(filters.get("free"), "1");
    assert.equal(snapshot.searchParams.has("model"), false);
    assert.equal(fixed.searchParams.get("model"), "demo/other:free");
    for (const link of [fixed, snapshot, inspect]) {
      assert.equal(link.searchParams.get("lang"), "go");
      assert.equal(link.searchParams.get("shell"), "cmd");
      assert.equal(link.searchParams.get("client"), "codex");
      assert.equal(link.searchParams.has("extra"), false);
    }
    assert.equal(panel.hidden, !valid);
    assert.equal(options.hidden, valid);
    assert.equal(code.textContent, valid ? id : "");
    assert.equal(alternate.hash, "#http-402");
    for (const url of [alternate, inspect]) {
      assert.equal(url.searchParams.get("model"), valid ? id : null);
      assert.equal(url.searchParams.has("extra"), false);
    }
  }
});

test("free guide switches every Python launcher together without changing model IDs", async () => {
  const { readFile } = await import("node:fs/promises");
  const { runInNewContext } = await import("node:vm");
  const script = await readFile("docs/assets/setup.js", "utf8");
  const toggles: { checked: boolean, onchange(): void }[] = [];
  const blocks = ["python3 preview.py --model x/y:free", "python3 check.py --check-key"].map(textContent => ({
    textContent, dataset: { copy: "Copy" }, before() {}, after() {}, querySelector() { return this; }
  }));
  const catalog = { href: "https://example.org/catalog/#filters=free=1" };
  const alternate = { href: "https://example.org/zh/free-models/#flash" };
  const document = {
    documentElement: { lang: "en" },
    querySelector: (key: string) => key === "header a[lang]" ? alternate : key === "[data-python-commands]",
    querySelectorAll: (s: string) => s === "[data-copy]" ? blocks : [], getElementById: (id: string) => id === "free-catalog" ? catalog : ({ matches: () => true }),
    createElement(tag: string) {
      const node = { checked: false, onchange() {}, append() {}, setAttribute() {} };
      if (tag === "input") toggles.push(node);
      return node;
    }
  };
  const location = new URL("https://example.org/free-models/?python=py&extra=private#flash");
  const history = { replaceState(_: unknown, title: string, url: URL) { location.href = url.href; } };
  runInNewContext(script, { document, URL, URLSearchParams, history, location, window: { addEventListener() {} } });
  assert.deepEqual(blocks.map(block => block.textContent), ["py -3 preview.py --model x/y:free", "py -3 check.py --check-key"]);
  assert.equal(alternate.href, "https://example.org/zh/free-models/?python=py#flash");
  assert.equal(catalog.href, "https://example.org/catalog/?python=py#filters=free=1");
  toggles[1]!.checked = false;
  toggles[1]!.onchange();
  assert.ok(toggles.every(toggle => !toggle.checked));
  assert.ok(blocks.every(block => block.textContent.startsWith("python3 ")));
  assert.equal(alternate.href, "https://example.org/zh/free-models/#flash");
  assert.equal(catalog.href, "https://example.org/catalog/#filters=free=1");
  assert.equal(location.href, "https://example.org/free-models/#flash");
  toggles[0]!.checked = true;
  toggles[0]!.onchange();
  assert.equal(location.href, "https://example.org/free-models/?python=py#flash");
});

test("homepage derives inspection commands from public links without copying other fields", async () => {
  const { readFile } = await import("node:fs/promises");
  const { runInNewContext } = await import("node:vm");
  class Block {
    flags: string[] = [];
    replaceChildren(...parts: (string | Block)[]) {
      this.flags = parts.flatMap(part => typeof part === "string" ? [] : [part.textContent]);
      this.textContent = parts.map(part => typeof part === "string" ? part : part.textContent).join("");
    }
    textContent = "";
    hidden = false;
    dataset = {};
    nextElementSibling = { textContent: "" };
    before() {}
    after() {}
    id = "";
    className = "";
    onclick = () => {};
    append(...parts: Block[]) {
      if (this.id !== "client-preview") return;
      previewPanel = this;
      const last = parts.at(-1);
      if (last?.className === "preview-npx") switchPreview = last.onclick;
      else previewCommand = last?.textContent;
    }
    setAttribute() {}
  }
  let input = () => {};
  const field = { value: "", setAttribute() {}, addEventListener(name: string, fn: typeof input) {
    if (name === "input") input = fn;
  } };
  const connectRunner = { checked: false, onchange() {}, click() { this.checked = !this.checked; this.onchange(); } };
  const npx = { checked: false, onchange() {} };
  const exaOffline = new Block(), exaLive = new Block();
  const live = new Block(), offline = new Block(), installReturn = new Block();
  const launcher = { checked: false, onchange() {} };
  const catalog = { hash: "", search: "", textContent: "Browse catalog" };
  const browse = new URL("https://sandbaseai.github.io/cli/catalog/");
  const freeShortcut = { hidden: true, href: "", removeAttribute() { this.href = ""; } };
  const quotaShortcut = { hidden: true, href: "", removeAttribute() { this.href = ""; } };
  const guide = new URL("https://sandbaseai.github.io/cli/guides/codex/");
  let editQuery = () => {};
  const queryInput = { value: "example", defaultValue: "example", select() {}, setAttribute() {},
    addEventListener(_: string, fn: typeof editQuery) { editQuery = fn; } };
  const queryReset = { disabled: true, onclick() {} };
  const queryJson = new Block();
  let switchPreview: (() => void) | undefined;
  let changeClient = () => {};
  let previewPanel: Block | undefined;
  let previewCommand: string | undefined;
  let notice = "";
  let scrolled = false;
  const queryFormat = { value: "sdk", onchange() {} };
  const nodes: Record<string, unknown> = {
    "#client": { options: [{ value: "cursor" }, { value: "codex" }], selectedOptions: [],
      addEventListener(name: string, callback: () => void) { if (name === "change") changeClient = callback; } },
    "#key-help": new URL("https://sandbaseai.github.io/cli/api-key/#format"),
    "#offline-help": new URL("https://sandbaseai.github.io/cli/sdk-offline/"),
    "#api-routes": { textContent: JSON.stringify({ namespaces: ["exa"], ids: [] }) },
    "#quota-help": new URL("https://sandbaseai.github.io/cli/api-quota/"),
    "#upgrade-windows": new URL("https://sandbaseai.github.io/cli/windows/#install"),
    "#connect": { scrollIntoView() { scrolled = true; } },
    "#steps": { replaceChildren() { notice = ""; }, append(node: Block) { notice = node.textContent; } }, "#install pre": new Block(), "#model-editor": {},
    "#query-format": queryFormat, "#query-input": queryInput, "#query-reset": queryReset, "#query-json": queryJson,
    "#query-error": new Block(), "#query-editor": new Block(),
    "#inspect-free": freeShortcut, "#inspect-quota": quotaShortcut, "#exa-preview": { hidden: true }, "#model-id": field, "#model-error": {}, "#inspect-catalog": catalog, "#model-placeholder": {},
    "#python-windows": launcher, "#python-choice": new Block(),
    "#connect-npx": connectRunner, "#connect-choice": new Block(),
    "#inspect-npx": npx, "#npx-choice": new Block(), "#inspect-install": new Block(), "#inspect-temporary": new Block(),
    "#exa-offline": exaOffline, "#inspect-example": exaLive,
    "#model-command": live, "#offline-command": offline, "#install-return": installReturn
  };
  const publicNpm = { checked: false, parentElement: { hidden: true }, onchange() {} };
  const original = 'verify &&\nnpm install --prefix "$HOME/.sandbase/cli" ./archive.tgz &&\nsandbase --version';
  const archiveCode = { textContent: original };
  Object.assign(nodes, { "#archive-npm": publicNpm, "#archive-install code": archiveCode });
  const archive = { checked: false };
  const registry = { checked: true };
  let changeMethod = (_event: { target: object }) => {};
  let toggle = () => {};
  const upgrade = { id: "upgrade", open: false, addEventListener(_: string, fn: typeof toggle) { toggle = fn; } };
  const recovery = { open: false, addEventListener(_: string, fn: typeof changeMethod) { changeMethod = fn; } };
  const help = { open: false, addEventListener() {} };
  Object.assign(nodes, { "#install-help": help, "#resume": recovery, '#resume input[value="1"]': archive, '#resume input[value="0"]': registry });
  const location = new URL("https://sandbaseai.github.io/cli/?model=exa%2Fsearch&client=cursor&client=codex&lang=go&extra=private");
  let restore = () => {};
  const source = { hidden: true, href: "", removeAttribute() { this.href = ""; } };
  const retry = { disabled: false, onclick() {} };
  const unavailable = { hidden: true };
  nodes["#inspect-retry"] = retry;
  nodes["#inspect-unavailable"] = unavailable;
  nodes["#inspect-source"] = source;
  const availability = { hidden: true };
  const related = { hidden: true, href: "", removeAttribute() { this.href = ""; } };
  nodes["#model-availability"] = availability;
  nodes["#related-listings"] = related;
  const requests: string[] = [];
  const prefs = new Map([["sandbase.inspect.npx", "1"]]);
  runInNewContext(await readFile("docs/assets/setup.js", "utf8"), {
    sessionStorage: { getItem: prefs.get.bind(prefs), setItem: prefs.set.bind(prefs), removeItem: prefs.delete.bind(prefs) },
    navigator: {}, TextDecoder, fetch: async (url: URL) => {
      requests.push(url.href);
      if (requests.length === 1) throw new Error("offline");
      return Response.json({ models: [
        { name: "exa/search", type: "api" }, { name: "demo/chat:free", type: "llm" }, { name: "demo/search", type: "api" },
        { name: "demo/a-b", type: "api" }, { name: "demo/a_b", type: "api", status: "coming_soon" },
        { name: "demo/planned", type: "api", status: "coming_soon" }, { name: "demo/later", tags: ["coming-soon"] }
      ] });
    },
    document: { currentScript: { src: "https://example.org/assets/setup.js?v=1" },
      documentElement: { lang: "en" }, querySelector: (s: string) => nodes[s],
      querySelectorAll: (s: string) => s === 'a[href="catalog/"], #inspect-catalog' ? [browse, catalog] : s === "a[data-model-link]" ? [guide] : s.startsWith("details#") ? [upgrade] : [], createElement: () => new Block() },
    history: { replaceState(_: unknown, title: string, url: URL) { location.href = url.href; } },
    URL, URLSearchParams, location, window: { addEventListener(name: string, fn: typeof restore) {
      if (name === "hashchange") restore = fn;
    } }
  });
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(requests, ["https://example.org/assets/search-v2-summary.json.gz"]);
  assert.equal(unavailable.hidden, false);
  retry.onclick();
  retry.onclick();
  assert.ok(retry.disabled);
  await new Promise(resolve => setImmediate(resolve));
  assert.ok(unavailable.hidden && !retry.disabled);
  assert.equal(requests[1], requests[0]);
  assert.equal(source.href, "https://github.com/sandbaseai/sandbase/blob/main/docs/models/exa/search.md#call-it");
  assert.equal(source.hidden, false);
  assert.equal(publicNpm.parentElement.hidden, false);
  assert.equal(archiveCode.textContent, original);
  publicNpm.checked = true;
  publicNpm.onchange();
  assert.equal(archiveCode.textContent, original.replace("--prefix", "--registry=https://registry.npmjs.org --prefix"));
  publicNpm.checked = false;
  publicNpm.onchange();
  assert.equal(archiveCode.textContent, original);
  queryInput.value = 'first line\n"中文"';
  editQuery();
  assert.deepEqual(JSON.parse(queryJson.textContent), { query: queryInput.value });
  assert.equal(queryReset.disabled, false);
  queryFormat.value = "http";
  queryFormat.onchange();
  assert.deepEqual(JSON.parse(queryJson.textContent), { model: "exa/search", query: queryInput.value });
  queryInput.value = "  \n ";
  editQuery();
  assert.equal(queryJson.hidden, true);
  queryFormat.value = "sdk";
  queryFormat.onchange();
  assert.equal(queryJson.textContent, "");
  queryReset.onclick();
  assert.equal(queryJson.hidden, false);
  assert.equal(queryReset.disabled, true);
  assert.deepEqual(JSON.parse(queryJson.textContent), { query: "example" });
  assert.equal(npx.checked, true);
  assert.equal(live.textContent, "npx -y @sandbaseai/cli@latest inspect exa/search");
  assert.equal(connectRunner.checked, true);
  connectRunner.checked = false;
  connectRunner.onchange();
  assert.equal(npx.checked, false);
  assert.equal(exaLive.textContent.split("\n")[1], "sandbase inspect exa/search");
  assert.equal(prefs.size, 0);
  npx.checked = true;
  npx.onchange();
  assert.deepEqual([...prefs], [["sandbase.inspect.npx", "1"]]);
  assert.equal(live.textContent, "npx -y @sandbaseai/cli@latest inspect exa/search");
  assert.equal(exaLive.textContent.split("\n")[1], "npx -y @sandbaseai/cli@latest inspect exa/search");
  assert.deepEqual(offline.flags, ["--show", "--json"]);
  assert.equal(offline.textContent, "python3 examples/python/import_catalog.py --show exa/search --json");
  npx.checked = false;
  npx.onchange();
  assert.equal(live.textContent, "sandbase inspect exa/search");
  const picker = nodes["#client"] as { value: string };
  assert.equal(picker.value, "");
  assert.match(notice, /unknown or repeated/);
  location.hash = "#verify";
  restore();
  assert.equal(scrolled, true);
  assert.equal(location.hash, "#connect");
  assert.equal(previewCommand, undefined);
  location.searchParams.delete("client");
  restore();
  assert.equal(previewCommand, "sandbase connect --dry-run");
  connectRunner.click();
  assert.equal(previewCommand, "npx -y @sandbaseai/cli@latest connect --dry-run");
  connectRunner.click();
  nodes["#client-preview"] = { open: true };
  location.hash = "#client-preview";
  Object.assign(picker, { value: "codex", selectedOptions: [{ value: "codex", dataset: { delivery: "adapter" } }] });
  changeClient();
  assert.equal(location.searchParams.get("client"), "codex");
  assert.equal(location.hash, "#client-preview");
  delete nodes["#client-preview"];
  assert.equal(previewCommand, "sandbase catalog --client codex");
  assert.ok(previewPanel);
  const panel = previewPanel as Block & { open: boolean; ontoggle(): void };
  panel.open = false;
  panel.ontoggle();
  assert.equal(location.hash, "#connect");
  panel.open = true;
  panel.ontoggle();
  assert.equal(location.hash, "#client-preview");
  panel.open = false;
  panel.ontoggle();
  assert.equal(location.hash, "#connect");
  assert.ok(switchPreview);
  switchPreview();
  assert.equal(location.searchParams.get("runner"), "npx");
  assert.equal(previewCommand, "npx -y @sandbaseai/cli@latest catalog --client codex");
  assert.equal(npx.checked, true);
  connectRunner.click();
  assert.equal(location.searchParams.has("runner"), false);
  assert.equal(previewCommand, "sandbase catalog --client codex");
  Object.assign(picker, { selectedOptions: [] });
  assert.equal(picker.value, "codex");
  assert.equal(notice, "");
  upgrade.open = true;
  toggle();
  assert.equal(location.hash, "#upgrade");
  upgrade.open = false;
  toggle();
  assert.equal(location.hash, "#install");
  archive.checked = true;
  changeMethod({ target: archive });
  assert.equal(location.hash, "#verify-archive");
  archive.checked = false;
  restore();
  assert.ok(help.open && recovery.open && archive.checked);
  assert.equal(location.searchParams.get("client"), "codex");
  archive.checked = false;
  changeMethod({ target: registry });
  assert.equal(location.hash, "#resume");
  const quotaHelp = nodes["#quota-help"] as URL;
  assert.equal(live.textContent, "sandbase inspect exa/search --client codex");
  assert.equal(exaLive.textContent, 'sandbase discover -q "exa search" -t api -l 3 --client codex\nsandbase inspect exa/search --client codex');
  assert.equal(browse.search, "?client=codex&lang=go");
  assert.equal(browse.hash, "");
  assert.equal(catalog.search, browse.search.slice(1));
  assert.equal(quotaShortcut.hidden, false);
  assert.equal(quotaShortcut.href, quotaHelp.href);
  assert.equal(quotaHelp.searchParams.get("lang"), "go");
  assert.equal(quotaHelp.searchParams.get("client"), "codex");
  assert.equal(quotaHelp.searchParams.get("model"), "exa/search");
  const upgradeWindows = nodes["#upgrade-windows"] as URL;
  assert.equal(upgradeWindows.hash, "#install");
  assert.equal(upgradeWindows.searchParams.get("client"), "codex");
  assert.equal(upgradeWindows.searchParams.get("model"), "exa/search");
  location.searchParams.delete("client");
  restore();
  assert.equal(picker.value, "");
  assert.equal(upgradeWindows.searchParams.has("client"), false);
  npx.checked = true;
  npx.onchange();
  assert.equal(location.searchParams.has("client"), false);
  assert.equal(location.searchParams.get("model"), "exa/search");
  assert.equal(location.searchParams.get("runner"), "npx");
  assert.equal(live.textContent, "npx -y @sandbaseai/cli@latest inspect exa/search");
  npx.checked = false;
  npx.onchange();
  assert.equal(location.searchParams.has("runner"), false);
  assert.equal(live.textContent, "sandbase inspect exa/search");
  const keyHelp = nodes["#key-help"] as URL;
  assert.equal(keyHelp.searchParams.get("model"), "exa/search");
  assert.equal(guide.searchParams.get("model"), "exa/search");
  assert.equal(Reflect.get(nodes["#exa-preview"]!, "hidden"), false);
  const base = "https://sandbaseai.github.io/cli/";
  for (const value of ["sandbase inspect \\\n  demo/a:free", "demo/a:free", "`demo/a:free`", '"demo/a:free"', "'demo/a:free'",
    "https://sandbaseai.github.io/cli/free-models/?model=demo%2Fa%3Afree#http-402",
    "https://sandbaseai.github.io/cli/free-models/?model=demo%2Fa%3Afree#trace-reader",
    "“demo/a:free”", "‘demo/a:free’", "「demo/a:free」", "sandbase.cmd inspect demo/a:free --json",
    'sandbase inspect -n "demo/a:free" -j', "sandbase.cmd inspect --json --name='demo/a:free'",
    "sandbase inspect demo/a:free --client codex", "sandbase inspect --client=claude-code -n demo/a:free -j",
    "npx -y @sandbaseai/cli@latest inspect -j -ndemo/a:free",
    "npx -y @sandbaseai/cli@latest llm --model demo/a:free",
    "npx.cmd -y @sandbaseai/cli@latest llm --model demo/a:free",
    "sandbase llm --model demo/a:free",
    "npx.cmd -y @sandbaseai/cli@latest llm opencode --model demo/a:free --dry-run",
    base + "zh/?model=demo%2Fa%3Afree&extra=ignored#inspect",
    base + "catalog/#filters=q=demo%2Fa%3Afree",
    "python3 examples/python/import_catalog.py --show demo/a:free --json",
    "py -3 examples/python/import_catalog.py --show demo/a:free --field max_tokens --json",
    "py -3 examples/python/import_catalog.py --show demo/a:free --json",
    "python3 examples/python/import_catalog.py --show demo/a:free",
    base + "text-cost/?model=demo%2Fa%3Afree&input=1000&output=200",
    "https://github.com/sandbaseai/sandbase/blob/58410f894685e208cc0464e8b2973499026e33f4/docs/models/demo/a~3Afree.md#call-it",
    "https://github.com/sandbaseai/sandbase/blob/main/catalog/models/demo/a~3Afree.json",
    "https://raw.githubusercontent.com/sandbaseai/sandbase/refs/heads/main/catalog/models/demo/a~3Afree.json",
    "docs/models/demo/a~3Afree.md", "catalog/models/demo/a~3Afree.json",
    "./docs/models/demo/a~3Afree.md", ".\\catalog\\models\\demo/a~3Afree.json",
    "https://github.com/sandbaseai/sandbase/blob/main/docs/models/demo/a~3Afree.md#call-it"]) {
    field.value = value;
    input();
    assert.equal(source.hidden, true);
    assert.equal(source.href, "");
    assert.equal(requests.length, 2);
    assert.equal(catalog.hash, "filters=q=demo%2Fa%3Afree");
    assert.equal(Reflect.get(nodes["#exa-preview"]!, "hidden"), true);
    assert.equal(guide.searchParams.has("model"), false);
    assert.equal(keyHelp.searchParams.has("model"), false);
    assert.equal(quotaHelp.searchParams.has("model"), false);
    assert.equal(live.textContent, "sandbase inspect demo/a:free");
    assert.equal(offline.textContent, "python3 examples/python/import_catalog.py --show demo/a:free --json");
  }
  const offlineHelp = nodes["#offline-help"] as URL;
  for (const value of ["py -3 -I examples/python/check_example.py sandbase_demo_search --language js",
    base + "zh/sdk-offline/?lang=js&model=demo%2Fsearch&python=py&client=cursor#examples"]) {
    field.value = value;
    input();
    for (const link of [offlineHelp, keyHelp]) {
      assert.equal(link.searchParams.get("model"), "demo/search");
      assert.equal(link.searchParams.get("lang"), "js");
      assert.equal(link.searchParams.get("python"), "py");
      assert.equal(link.searchParams.has("client"), false);
    }
  }
  for (const value of ["python3 -I examples/python/check_example.py demo/search && echo test",
    "python3 -I examples/python/check_example.py demo/search --language ruby",
    base + "sdk-offline/?model=demo/search&lang=js&lang=go#examples",
    base + "sdk-offline/?model=demo/search&secret=private#examples"]) {
    field.value = value;
    input();
    assert.equal(live.textContent, "sandbase inspect MODEL_ID");
    assert.equal(offlineHelp.searchParams.has("model"), false);
  }
  field.value = "demo/search";
  input();
  assert.equal(new URL(quotaShortcut.href).searchParams.get("model"), "demo/search");
  assert.equal(quotaHelp.searchParams.has("model"), false);
  assert.equal(offlineHelp.searchParams.get("model"), "demo/search");
  assert.equal(offlineHelp.hash, "#examples");
  assert.equal(location.searchParams.has("model"), false);
  field.value = "demo/chat:free";
  input();
  assert.equal(quotaShortcut.href, "");
  assert.equal(new URL(freeShortcut.href).hash, "#http-402");
  assert.equal(new URL(freeShortcut.href).searchParams.get("model"), "demo/chat:free");
  assert.equal(source.href, "https://github.com/sandbaseai/sandbase/blob/main/docs/models/demo/chat~3Afree.md#call-it");
  field.value = "sandbase_demo_chat_free";
  input();
  assert.equal(new URL(freeShortcut.href).searchParams.get("model"), "demo/chat:free");
  assert.equal(source.href, "https://github.com/sandbaseai/sandbase/blob/main/docs/models/demo/chat~3Afree.md#call-it");
  field.value = "sandbase_demo_search";
  input();
  assert.equal(new URL(quotaShortcut.href).searchParams.get("model"), "demo/search");
  for (const link of [offlineHelp, keyHelp]) {
    assert.equal(link.searchParams.get("model"), "demo/search");
    assert.equal(link.searchParams.get("lang"), "go");
    assert.equal(link.searchParams.has("extra"), false);
  }
  assert.equal(live.textContent, "sandbase inspect sandbase_demo_search");
  assert.equal(catalog.hash, "filters=q=sandbase_demo_search");
  for (const id of ["demo/planned", "sandbase_demo_planned", "demo/later", "sandbase_demo_later", "demo/private", "sandbase_demo_a_b", "sandbase_demo_private"]) {
    field.value = id;
    input();
    assert.equal(source.href, "");
    assert.equal(availability.hidden, !["demo/planned", "sandbase_demo_planned", "demo/later", "sandbase_demo_later"].includes(id));
    if (id === "demo/planned" || id === "sandbase_demo_planned") assert.equal(new URL(related.href).hash, "#filters=q=demo%2F&type=api");
    else assert.equal(related.href, "");
    assert.equal(offlineHelp.hash, "");
    assert.equal(offlineHelp.searchParams.has("model"), false);
    assert.equal(keyHelp.searchParams.has("model"), false);
    assert.equal(freeShortcut.href, "");
    assert.equal(quotaShortcut.href, "");
    assert.equal(source.hidden, true);
  }
  assert.equal(requests.length, 2);
  for (const suffix of ["", "-1214"]) {
    const id = "deepseek/deepseek-v4.1-flash" + suffix;
    for (const free of [true, false]) {
      field.value = "https://www.sandbase.ai/models/" + id + (free ? "-free" : "");
      input();
      assert.equal(live.textContent, "sandbase inspect " + id + (free ? ":free" : ""));
    }
  }
  for (const locale of ["", "zh/"]) {
    const quota = base + locale + "api-quota/?model=taobao%2Fsearch%2Fitems";
    const message = nodes["#model-error"] as Block;
    for (const suffix of ["&client=cursor&client=codex", "&lang=invalid", "&extra=private", "&input=120&output=12", "#unknown"]) {
      field.value = quota + suffix;
      input();
      assert.equal(live.textContent, "sandbase inspect MODEL_ID");
      assert.equal(catalog.hash, "");
      assert.match(message.textContent, /full model or API ID/);
    }
    for (const section of ["main", "http-503", "trace-reader", "remaining"]) {
      field.value = quota + "&client=cursor&shell=cmd&lang=go#" + section;
      input();
      assert.equal(live.textContent, "sandbase inspect taobao/search/items");
      assert.equal(message.textContent, "");
    }
  }
  for (const value of [base + "?model=demo/other#preview", base + "text-cost/?model=exa/search#preview",
    base + "?model=a/b&model=c/d", base + "catalog/#filters=q=a/b&type=api",
    "https://sandbaseai.github.io/cli/free-models/?model=demo%2Fa#http-402",
    "“demo/a:free’", "`demo/a:free` extra", "`sandbase inspect demo/a:free`",
    "sandbase inspect -n 'demo/a:free", "sandbase inspect -n demo/a:free && echo test",
    "sandbase inspect demo/a:free --client codex --client cursor", "sandbase inspect demo/a:free --client codex && echo test",
    "sandbase llm --model demo/a:free && echo test",
    "sandbase inspect --name=demo/a:free -n demo/b",
    "py -3 examples/python/import_catalog.py --show demo/a:free --field x;echo --json",
    "py -3 examples/python/import_catalog.py --show demo/a:free --json && echo test",
    "python3 examples/python/import_catalog.py --show demo/a:free --remote --json",
    base + "catalog/#filters=q=sandbase_bing_reverse_image&free=1",
    base + "text-cost/?model=a/b#compare", base + "text-cost/?model=a/b#filter=a&compare", "https://example.org/?model=a/b", "a/b;echo", "demo/../a"]) {
    field.value = value;
    input();
    assert.equal(catalog.hash, "");
    assert.equal(catalog.textContent, "Browse catalog");
    assert.equal(live.textContent, "sandbase inspect MODEL_ID");
    assert.equal(installReturn.hidden, true);
  }
  launcher.checked = true;
  launcher.onchange();
  assert.equal(location.searchParams.get("python"), "py");
  assert.equal(exaOffline.textContent, "py -3 examples/python/import_catalog.py --show sandbase_exa_search --json");
  assert.equal(guide.searchParams.get("python"), "py");
  assert.equal(offline.textContent, "py -3 examples/python/import_catalog.py --show MODEL_ID --json");
  field.value = base + "zh/catalog/?python=py#filters=q=sandbase_bing_reverse_image";
  input();
  assert.equal(live.textContent, "sandbase inspect sandbase_bing_reverse_image");
  field.value = "sandbase inspect -n sandbase_bing_reverse_image -j";
  input();
  assert.equal(installReturn.hidden, false);
  assert.equal(live.textContent, "sandbase inspect sandbase_bing_reverse_image");
  assert.equal(offline.textContent, "py -3 examples/python/import_catalog.py --show sandbase_bing_reverse_image --json");
  launcher.checked = false;
  launcher.onchange();
  assert.equal(offline.textContent, "python3 examples/python/import_catalog.py --show sandbase_bing_reverse_image --json");
  assert.equal(location.searchParams.has("python"), false);
  assert.equal(guide.searchParams.has("python"), false);
  assert.equal(catalog.hash, "filters=q=sandbase_bing_reverse_image");
  field.value = "exa/search";
  input();
  assert.equal(guide.searchParams.get("model"), "exa/search");
  assert.equal(Reflect.get(nodes["#exa-preview"]!, "hidden"), false);
  field.value = "demo/private";
  input();
  assert.equal(quotaShortcut.hidden, true);
  assert.equal(quotaShortcut.href, "");
  location.hash = "#preview";
  restore();
  assert.equal(location.searchParams.get("model"), "exa/search");
  assert.equal(field.value, "demo/private");
  location.hash = "#inspect";
  restore();
  assert.equal(location.searchParams.has("model"), false);
  assert.equal(live.textContent, "sandbase inspect demo/private");
});

test("task search applies one recognized client to every copied command", async () => {
  const { readFile } = await import("node:fs/promises");
  const { runInNewContext } = await import("node:vm");
  const script = await readFile("docs/assets/setup.js", "utf8");
  for (const lang of ["", "zh/"]) {
    const html = await readFile("docs/" + lang + "search/index.html", "utf8");
    const examples = [...html.matchAll(/<pre data-copy="[^"]+"><code>(.*?)<\/code>/g)].map(m => m[1]!);
    assert.equal(examples.length, 4);
    for (const query of ["cursor", "unknown", "cursor&client=codex", "--help"]) {
      const codes = examples.map(textContent => ({ textContent }));
      const location = new URL("https://example.org/search/?shell=cmd&client=" + query);
      const document = { documentElement: { lang }, querySelector: () => null,
        querySelectorAll: (s: string) => s.includes(".search-guide") ? codes : [] };
      runInNewContext(script, { document, location, URL, URLSearchParams });
      assert.deepEqual(codes.map(code => code.textContent), examples.map(command =>
        command.replace(/^npx /, "npx.cmd ") + (query === "cursor" ? " --client cursor" : "")));
    }
  }
});

test("task search preserves launcher and client choices without overriding fixed examples", async () => {
  const { readFile } = await import("node:fs/promises");
  const { runInNewContext } = await import("node:vm");
  const location = new URL("https://sandbaseai.github.io/cli/search/?client=cursor&shell=cmd&python=py&lang=go&model=foo/bar&extra=private");
  const links = ["../catalog/#filters=q=exa%2Fsearch", "../api-quota/?model=exa%2Fsearch", "../#connect"]
    .map(path => Object.assign(new URL(path, location), { dataset: {} }));
  const document = {
    documentElement: { lang: "en" }, querySelector: () => null,
    querySelectorAll: (s: string) => s === "a[data-search-context]" ? links : []
  };
  runInNewContext(await readFile("docs/assets/setup.js", "utf8"), { document, location, URL, URLSearchParams });
  for (const link of links) {
    assert.equal(link.searchParams.get("client"), "cursor");
    assert.equal(link.searchParams.get("shell"), "cmd");
    assert.equal(link.searchParams.get("python"), "py");
    assert.equal(link.searchParams.has("extra"), false);
    assert.equal(link.searchParams.get("model"), link.pathname.endsWith("api-quota/") ? "exa/search" : null);
    assert.equal(link.searchParams.get("lang"), "go");
  }
  assert.equal(links[0]!.hash, "#filters=q=exa%2Fsearch");
  location.searchParams.append("python", "python3");
  for (const link of links) link.searchParams.delete("python");
  runInNewContext(await readFile("docs/assets/setup.js", "utf8"), { document, location, URL, URLSearchParams });
  for (const link of links) {
    assert.equal(link.searchParams.has("python"), false);
    assert.equal(link.searchParams.get("shell"), "cmd");
  }
});

test("API key setup returns to the public inspection without forwarding unrelated fields", async () => {
  const { readFile } = await import("node:fs/promises");
  const { runInNewContext } = await import("node:vm");
  const script = await readFile("docs/assets/setup.js", "utf8");
  for (const query of ["client=codex", "client=codex&client=cursor"]) {
    const location = new URL("https://example.org/api-key/?model=a/b:free&lang=go&python=py&shell=cmd&extra=ignored&" + query + "#curl");
    const login = new URL("../#install", location);
    const back = new URL("../#inspect", location);
    const language = new URL("../zh/api-key/", location);
    const offline = new URL("../sdk-offline/#examples", location);
    const external = new URL("https://www.sandbase.ai/console/keys");
    const document = {
      documentElement: { lang: "en" },
      querySelector: (s: string) => s === "header a[lang]" ? language : s === "#auth-guide-return" ? login : s === "#key-guide",
      querySelectorAll: (s: string) => s === "a[data-model-link]" ? [back, language, offline, login, external] : [],
      getElementById: () => ({ matches: () => true })
    };
    runInNewContext(script, { document, location, URL, URLSearchParams, window: { addEventListener() {} } });
    assert.equal(back.hash, "#inspect");
    assert.equal(language.hash, "#curl");
    assert.equal(external.search, "");
    assert.equal(offline.hash, "#examples");
    assert.equal(offline.searchParams.get("lang"), "go");
    assert.equal(language.searchParams.get("lang"), "go");
    assert.equal(back.searchParams.get("lang"), "go");
    assert.equal(login.pathname + login.hash, query === "client=codex" ? "/guides/codex/#sign-in" : "/#install");
    assert.equal(login.searchParams.get("lang"), "go");
    for (const link of [back, language, offline, login]) {
      assert.equal(link.searchParams.get("model"), "a/b:free");
      assert.equal(link.searchParams.get("client"), query === "client=codex" ? "codex" : null);
      assert.equal(link.searchParams.get("shell"), "cmd");
      assert.equal(link.searchParams.get("python"), "py");
      assert.equal(link.searchParams.has("extra"), false);
    }
  }
});

test("Windows recovery keeps one client and model across language switches", async () => {
  const { readFile } = await import("node:fs/promises");
  const { runInNewContext } = await import("node:vm");
  const script = await readFile("docs/assets/setup.js", "utf8");
  for (const value of ["codex", "rovo", "claude-code", "a&client=b", "a%20b", "bad/arg"]) {
    const origin = value === "codex" ? "return=quota" : "return=quota&return=other";
    const location = new URL("https://example.org/windows/?model=a/b:free&private=ignored&" + origin + "&client=" + value + "#path");
    const back = { href: "https://example.org/?shell=cmd#connect" };
    const trial = new URL("https://example.org/?shell=cmd&runner=npx#connect");
    const key = new URL("https://example.org/api-key/?shell=cmd#powershell");
    const language = Object.assign(new URL("https://example.org/zh/windows/"), { lang: "zh-CN" });
    const document = {
      documentElement: { lang: "en" },
      querySelector: (s: string) => s === "#windows-return" ? back : s === "header a[lang]" ? language : null,
      querySelectorAll: (s: string) => s === "a[data-model-link]" ? [back, language, key, trial] : [],
      getElementById: () => ({ matches: () => true })
    };
    runInNewContext(script, { document, location, URL, URLSearchParams, window: { addEventListener() {} } });
    assert.equal(language.hash, "#path");
    assert.equal(key.searchParams.get("shell"), "cmd");
    assert.equal(new URL(back.href).hash, "#connect");
    assert.equal(new URL(back.href).searchParams.get("return"), value === "codex" ? "quota" : null);
    assert.equal(language.searchParams.get("return"), value === "codex" ? "quota" : null);
    assert.equal(key.searchParams.has("return"), false);
    assert.equal(trial.searchParams.get("runner"), "npx");
    assert.equal(trial.searchParams.get("shell"), "cmd");
    for (const link of [new URL(back.href), language, key, trial]) {
      assert.equal(link.searchParams.get("client"), ["codex", "rovo", "claude-code"].includes(value) ? value : null);
      assert.equal(link.searchParams.get("model"), "a/b:free");
      assert.equal(link.searchParams.has("private"), false);
    }
  }
});

test("quota search accepts bilingual task phrases and still rejects partial commands", async () => {
  const { readFile } = await import("node:fs/promises");
  const { runInNewContext } = await import("node:vm");
  const script = await readFile("docs/assets/setup.js", "utf8");
  const ids = ["douyin/video-comments", "douyin/comment-replies", "bilibili/comments", "weibo/hot-search"];
  const vendors = ["Douyin", "Douyin", "Bilibili", "Weibo"];
  const filter = { value: "", oninput() {} };
  class Option {
    value: string;
    constructor(value: string) { this.value = value; }
  }
  const options = [new Option("")];
  const select = { options, replaceChildren(first: Option, ...groups: Option[][]) {
    options.splice(0, options.length, first, ...groups.flat());
  } };
  const picker = { querySelector: (key: string) => key === "select" ? select : key === "#quota-filter" ? filter : {} };
  for (const lang of ["en", "zh-CN"]) {
    const document = {
      documentElement: { lang }, querySelectorAll: () => [],
      createElement: () => Object.assign([], { append: Array.prototype.push }),
      querySelector: (key: string) => key === "#quota-picker" ? picker : key === "#quota-command" ? {} :
        key === "#quota-eligibility" ? { textContent: JSON.stringify({ ids, vendors }) } : null
    };
    runInNewContext(script, { document, Option, location: new URL("https://example.org/api-quota/"), URL, URLSearchParams });
    for (const [query, expected] of [["free API comments", 3], ["抖音免费接口评论", 2],
      ["Douyin comments", 2], ["B站评论", 1], ["微博热搜", 1], ["sandbase inspect douyin/video", 0],
      ["sandbase inspect douyin/video-comments", 1], ["", 4]] as const) {
      filter.value = query;
      filter.oninput();
      assert.equal(options.length - 1, expected, query);
    }
  }
});

test("localized guide inspection keeps one model ID on local links only", async () => {
  const { readFile } = await import("node:fs/promises");
  const { runInNewContext } = await import("node:vm");
  const script = await readFile("docs/assets/setup.js", "utf8");
  for (const lang of ["en", "zh-CN"]) {
    for (const search of ["?model=deepseek%2Fchat%3Afree&other=ignored&python=py", "?model=deepseek%2Fchat%3Afree&shell=cmd&client=cursor", "?python=py", "?model=x/y&model=a/b", "?model=a%2Fb%20x", ""]) {
      const entry = { hash: "", textContent: "Catalog" };
      const panel = { hidden: true };
      const quota = { textContent: "original" };
      const balance = { textContent: "npx -y @sandbaseai/cli@latest balance --json" };
      const recent = { textContent: "npx -y @sandbaseai/cli@latest runs list" };
      const statusCheck = { textContent: "npx -y @sandbaseai/cli@latest runs get -r RUN_ID" };
      const example = { hidden: false };
      const prompt = { textContent: "original" };
      const back = { hidden: true };
      const guideReturn = { href: "https://example.org/guides/", textContent: "" };
      const links = [{ href: "https://example.org/?client=codex#inspect" }, { href: "https://github.com/sandbaseai/cli" }, guideReturn];
      const document = {
        documentElement: { lang },
        getElementById: () => null,
        querySelector: (s: string) => s === "#catalog-entry" ? entry : s === "#catalog-return" ? panel :
          s === "#quota-guide-return" ? guideReturn : s === "#quota-command" ? quota : s === "#quota-example" ? example :
          s === "#inspection-prompt" ? prompt : s === "#return-to-price" ? back : null,
        querySelectorAll: (s: string) => s === "a[data-model-link]" ? links :
          s.includes(".quota-guide") ? [quota, balance, recent, statusCheck] : [],
      };
      runInNewContext(script, { document, URL, URLSearchParams, location: new URL("https://example.org/" + search) });
      const valid = search.startsWith("?model=deepseek");
      const launcher = search.includes("shell=cmd") ? "npx.cmd" : "npx";
      const suffix = search.includes("client=cursor") ? " --client cursor" : "";
      assert.equal(quota.textContent, valid ? launcher + " -y @sandbaseai/cli@latest inspect deepseek/chat:free --json" + suffix : "original");
      const guideUrl = new URL(guideReturn.href);
      assert.equal(guideUrl.pathname + guideUrl.hash, suffix ? "/guides/cursor/#verify" : "/guides/");
      assert.equal(guideUrl.searchParams.get("model"), valid ? "deepseek/chat:free" : null);
      assert.equal(balance.textContent, launcher + " -y @sandbaseai/cli@latest balance --json" + suffix);
      assert.equal(recent.textContent, launcher + " -y @sandbaseai/cli@latest runs list" + suffix);
      assert.equal(statusCheck.textContent, launcher + " -y @sandbaseai/cli@latest runs get -r RUN_ID" + suffix);
      assert.equal(example.hidden, valid);
      assert.equal(panel.hidden, !valid);
      assert.equal(entry.hash, valid ? "filters=q=deepseek%2Fchat%3Afree" : "");
      assert.equal(entry.textContent, "Catalog");
      assert.equal(back.hidden, !valid);
      assert.equal(prompt.textContent.includes("deepseek/chat:free"), valid);
      const local = new URL(links[0]!.href);
      assert.equal(local.searchParams.get("model"), valid ? "deepseek/chat:free" : null);
      assert.equal(local.searchParams.get("client"), search.includes("client=cursor") ? "cursor" : "codex");
      assert.equal(local.searchParams.has("other"), false);
      assert.equal(local.searchParams.get("python"), search.includes("python=py") ? "py" : null);
      assert.equal(links[1]!.href, "https://github.com/sandbaseai/cli");
    }
  }
});

test("both browser catalogs are discoverable and use the same local search script", async () => {
  const { readFile } = await import("node:fs/promises");
  for (const lang of ["", "zh/"]) {
    const path = lang + "catalog/";
    const html = await readFile("docs/" + path + "index.html", "utf8");
    assert.ok(html.includes('rel="canonical" href="https://sandbaseai.github.io/cli/' + path + '"'));
    assert.ok(html.includes("assets/catalog.js"));
    const source = await readFile("docs/assets/catalog.js", "utf8");
    const ids = source.match(/const clients = new Set\((\[.*?\])\);/)?.[1];
    assert.deepEqual(JSON.parse(ids ?? "[]"), clientCatalog.map(entry => entry.id));
    assert.ok((await readFile("docs/assets/text-cost.js", "utf8")).includes("const clients = new Set(" + ids + ")"));
    const [fallback, interactive] = html.split('<div id="interactive-directory" hidden>');
    assert.ok(fallback?.includes('id="static-directory"'));
    for (const file of ["INDEX.md", "platforms/README.md", "browse/free-quota.md"]) {
      assert.ok(fallback?.includes("sandbaseai/sandbase/blob/main/docs/" + file));
    }
    assert.ok(interactive?.includes('<form id="lookup">'));
    const styles = await Promise.all(["guide", "catalog"].map(name => readFile("docs/assets/" + name + ".css", "utf8")));
    assert.ok(html.includes('<style id="catalog-styles">\n' + styles.join("") + '</style>'),
      "Regenerate inline styles with scripts/build-search-snapshot.mjs");
    assert.doesNotMatch(html, /<link rel="stylesheet"/);
    for (const name of ["Python", "TypeScript", "Go"]) {
      assert.ok(html.includes("/sdk/" + name.toLowerCase() + '">' + name + ' SDK</a>'));
    }
    const home = await readFile("docs/" + lang + "index.html", "utf8");
    const actions = home.match(/<div class="actions">([\s\S]*?)<\/div>/)?.[1] ?? "";
    assert.match(actions, /href="#install"/);
    assert.match(actions, /href="catalog\/"/);
    for (const file of ["sitemap.xml", "llms.txt"]) {
      assert.ok((await readFile("docs/" + file, "utf8")).includes("/cli/" + path));
    }
  }
});

test("catalog searches stay local, preserve IDs and exclude paid lookalikes", async () => {
  const { readFile } = await import("node:fs/promises");
  const { runInNewContext } = await import("node:vm");
  const requests: string[] = [];
  const items = ["demo/chat:free-preview", "demo/chat:free"].map(name => ({
    name, vendor: "Demo", type: "llm", tags: ["chat"], record: "catalog/models/demo/chat~3Afree.json"
  }));
  let focused: Element | undefined;
  class Element {
    children: Element[] = [];
    closest() { return null; }
    getClientRects() { return [{}]; }
    insertBefore(child: Element, before: Element) {
      this.children = this.children.filter(node => node !== child);
      this.children.splice(this.children.indexOf(before), 0, child);
    }
    value = "";
    textContent = "";
    href = "";
    visible = false;
    focus() { focused = this; }
    scrollIntoView() { this.visible = true; }
    append(...nodes: Element[]) { this.children.push(...nodes); }
    replaceChildren(...nodes: (Element | string)[]) {
      if (nodes.some(node => typeof node === "string")) {
        this.textContent = nodes.map(node => typeof node === "string" ? node : node.textContent).join("");
      }
      this.children = nodes.filter((node): node is Element => typeof node !== "string");
    }
    setAttribute(name: string, value: string) { Object.assign(this, { [name]: value }); }
  }
  const results = new Element();
  const query = new Element();
  const lookup = {} as { oninput(event: object): void; onsubmit: (event: { preventDefault(): void; submitter?: { value: string } }) => Promise<void> };
  const nodes = new Map<string, object>([["lookup", lookup], ["query", query], ["results", results]]);
  const script = await readFile("docs/assets/catalog.js", "utf8");
  const copied: string[] = [];
  const context = {
    navigator: { clipboard: { writeText: async (value: string) => { copied.push(value); } } },
    document: {
      documentElement: { lang: "zh" },
      querySelectorAll: () => [],
      createElement: () => new Element(),
      getElementById(id: string) {
        if (!nodes.has(id)) nodes.set(id, new Element());
        return nodes.get(id);
      }
    },
    AbortController, URL, URLSearchParams, setTimeout, clearTimeout,
    fetch: async (url: string) => {
      requests.push(url);
      return { ok: true, json: async () => url.endsWith("/free.json")
        ? { generated_at: "now", scope: "free", count: 1, models: [items[1]] }
        : { generated_at: "now", models: items } };
    }
  };
  runInNewContext(script, { ...context, window: { addEventListener() {} },
    location: new URL("https://sandbaseai.github.io/cli/catalog/?client=codex&shell=cmd&python=py&lang=go&extra=private")
  });
  query.value = "demo/chat:free";
  await lookup.onsubmit({ preventDefault() {} });
  const helpLinks = results.children[0]!.children.at(-1)!.children.at(-1)!.children;
  assert.ok(helpLinks.some(link => link.href ===
    "../free-models/?model=demo%2Fchat%3Afree&python=py&shell=cmd&client=codex&lang=go#http-402"));
  requests.length = 0;
  query.value = "";
  runInNewContext(script, context);
  for (const term of ["free image models", "free AI video model", "free audio models", "free embedding models"]) {
    query.value = term;
    await lookup.onsubmit({ preventDefault() {} });
    assert.equal(results.children.length, 0, term);
  }
  for (const term of ["免费聊天", "免费对话模型", "免费 模型", "free chat demo",
    "free AI models", "free AI model", "免费AI模型", "免费 AI 模型", "demo free AI models", "free text models",
    "free llm", "Free LLMs", "免费大模型", "免费 大模型", "免费语言模型", "免费LLM", "demo free LLMs", "free chat models", "free language model", "demo/chat:free",
    "https://sandbaseai.github.io/cli/zh/free-models/?model=demo%2Fchat%3Afree&lang=go#http-402"]) {
    query.value = term;
    await lookup.onsubmit({ preventDefault() {} });
    assert.equal(results.children.length, 1);
    assert.equal(results.children[0]?.children[0]?.textContent, "demo/chat:free");
    assert.equal(results.children[0]?.children.at(-2)?.href, "../?model=demo%2Fchat%3Afree#inspect");
  }
  const firstRow = results.children[0]!.children;
  assert.ok(firstRow.some(child => child.href === "../sdk-offline/?model=demo%2Fchat%3Afree#examples"));
  assert.ok(firstRow.some(child => child.href ===
    "https://github.com/sandbaseai/sandbase/blob/main/docs/models/demo/chat~3Afree.md#call-it"));
  const panel = firstRow.at(-1)!.children;
  assert.equal(panel[1]!.textContent, "加载参数类型和限制");
  for (const control of [panel[0]!, panel[1]!, firstRow.at(-2)!]) {
    assert.equal(Reflect.get(control, "ariaLabel"), control.textContent + " · demo/chat:free");
  }
  const commands = panel.slice(3);
  const report = new URL(commands.at(-1)!.children[0]!.href);
  assert.equal(report.origin + report.pathname, "https://github.com/sandbaseai/sandbase/issues/new");
  assert.deepEqual(Object.fromEntries(report.searchParams), {
    template: "catalog-issue.yml", model: "demo/chat:free", title: "[catalog] demo/chat:free"
  });
  const feedback = commands.at(-1)!.children;
  assert.ok(feedback.some(link => link.href === "../free-models/?model=demo%2Fchat%3Afree#http-402"));
  const failure = new URL(feedback.at(-1)!.href);
  assert.equal(failure.origin + failure.pathname, "https://github.com/sandbaseai/sandbase/issues/new");
  assert.deepEqual(Object.fromEntries(failure.searchParams), {
    template: "free-model.yml", model: "demo/chat:free"
  });
  assert.deepEqual(commands[1]!.children.map(node => node.textContent), ["--show", "--json"]);
  assert.equal(commands[7]!.textContent, "sandbase_demo_chat_free");
  const setup = "npx -y @sandbaseai/cli@latest llm --model demo/chat:free";
  assert.equal(commands[10]!.textContent, setup);
  const copyControls = [firstRow[1]!, commands[2]!, commands[5]!, commands[8]!, commands[11]!];
  const originalLabels = copyControls.map(button => button.textContent);
  for (const button of copyControls) {
    await (button as unknown as { onclick(): Promise<void> }).onclick();
  }
  assert.deepEqual(copyControls.map(button => button.textContent), [...originalLabels.slice(0, 4), "已复制"]);
  assert.deepEqual(copied, ["demo/chat:free",
    "python3 examples/python/import_catalog.py --show demo/chat:free --json", "sandbase inspect demo/chat:free",
    "sandbase_demo_chat_free", setup]);
  const picker = commands[9]!.children[0]! as unknown as { value: string; onchange(): void };
  picker.value = "opencode";
  picker.onchange();
  assert.equal(commands[10]!.textContent, "npx -y @sandbaseai/cli@latest llm opencode --model demo/chat:free --dry-run");
  assert.equal(commands[11]!.textContent, "复制预览命令");
  picker.value = "";
  picker.onchange();
  assert.equal(commands[10]!.textContent, setup);
  const originalId = items[1]!.name;
  items[1]!.name = "deepseek/deepseek-v4.1-flash:free";
  for (const term of ["免费DeepSeek", "DeepSeek免费版", "免费 DeepSeek 模型", "DeepSeek:free",
    "深度求索免费模型", "free DeepSeek models", "免费DeepSeek V4.1 Flash"]) {
    query.value = term;
    await lookup.onsubmit({ preventDefault() {} });
    assert.deepEqual(results.children.map(row => row.children[0]?.textContent), [items[1]!.name], term);
  }
  query.value = "免费DeepSeek V9";
  await lookup.onsubmit({ preventDefault() {} });
  assert.equal(results.children.length, 0);
  items[1]!.name = originalId;
  Object.assign(items[0]!, { description: "reasoning function_calling", tags: ["chat", "vision"] });
  items[1]!.tags.push("vision", "reasoning", "function_calling");
  for (const term of ["推理 视觉", "免费推理", "工具调用", "视觉模型 函数调用",
    "tool calling", "function calling", "free reasoning models", "free vision models", "vision models tool calling"]) {
    query.value = term;
    await lookup.onsubmit({ preventDefault() {} });
    assert.equal(results.children.length, 1, term);
    assert.equal(results.children[0]?.children[0]?.textContent, "demo/chat:free");
  }
  items[1]!.tags.push("coming-soon");
  query.value = "tool calling";
  await lookup.onsubmit({ preventDefault() {} });
  assert.equal(results.children.length, 0);
  query.value = "demo/chat:free";
  await lookup.onsubmit({ preventDefault() {} });
  const planned = results.children[0]!.children;
  assert.ok(planned.some(child => child.textContent.includes("尚不可调用")));
  assert.ok(planned.some(child => child.href?.endsWith("demo/chat~3Afree.md")));
  assert.ok(!planned.some(child => child.href?.endsWith("#call-it")));
  assert.ok(!planned.at(-1)!.children.some(child => child.textContent === "sandbase_demo_chat_free"));
  items[1]!.tags.pop();
  Object.assign(items[1]!, { status: "coming_soon" });
  await lookup.onsubmit({ preventDefault() {} });
  assert.ok(results.children[0]!.children.some(child => child.textContent.includes("尚不可调用")));
  assert.ok(!results.children[0]!.children.some(child => child.href?.endsWith("#call-it")));
  Reflect.deleteProperty(items[1]!, "status");
  items.push({ ...items[0]!, name: "demo/unsafe;exit" });
  query.value = "unsafe";
  await lookup.onsubmit({ preventDefault() {} });
  assert.equal(results.children[0]?.children.some(child => "onclick" in child), false);
  for (const [name, tag] of [["demo/other", "mentions text-to-image"], ["demo/draw", "text-to-image"],
    ["demo/audio", "text-to-speech"], ["demo/transcribe", "speech-to-text"], ["exa/search", "web-search"]] as const) {
    items.push({ name, ...(name === "exa/search" ? { display_name: "Exa Search" } : {}), vendor: "Demo", type: name === "demo/draw" ? "image" : "api", tags: [tag], record: "catalog/models/demo/item.json" });
  }
  const weatherItems = [{ ...items[0]!, name: "other/archive", type: "api", tags: ["weather"], description: "Weather forecast archive" },
    { ...items[0]!, name: "demo/forecast", type: "api", vendor: "Demo", display_name: "Demo Weather Forecast" }];
  items.push(...weatherItems);
  for (const phrase of ["天气预报", "weather forecast"]) {
    query.value = phrase;
    await lookup.onsubmit({ preventDefault() {} });
    assert.deepEqual(results.children.map(row => row.children[0]?.textContent), ["demo/forecast", "other/archive"]);
  }
  items.splice(-2);
  for (const [phrase, tag] of [["空气质量 接口", "air-quality"], ["天气预报API", "weather-forecast"],
    ["地震", "earthquake"], ["汇率查询", "exchange-rate"], ["月相 API", "moon-phase"],
    ["航班动态 API", "flight-status"], ["机票查询", "google-flights/search"], ["谷歌翻译", "google/translate"],
    ["地址转经纬度", "geocode"], ["经纬度转地址", "reverse-geocode"], ["邮编查询", "lookup-postal-code"],
    ["日出日落", "sun-moon-day"], ["货币换算", "convert-currency"]] as const) {
    items.push({ ...items[0]!, type: "api", name: "demo/" + tag },
      { ...items[0]!, type: "image", name: "image/" + tag });
    query.value = phrase;
    await lookup.onsubmit({ preventDefault() {} });
    assert.deepEqual(results.children.map(row => row.children[0]?.textContent), ["demo/" + tag], phrase);
    items.splice(-2);
  }
  items.push({ ...items[0]!, name: "demo/image-to-prompt", type: "api", tags: ["image-to-prompt"] },
    { ...items[0]!, name: "demo/movie", type: "video", tags: ["image-to-video", "text-to-video"] },
    { ...items[0]!, name: "demo/voice", type: "audio", tags: ["mentions image-to-video", "speech-to-text"] });
  for (const [term, name] of [["图像生成", "demo/draw"], ["text to image", "demo/draw"],
    ["会议转写", "demo/voice"], ["录音转文字", "demo/voice"], ["transcribe recording", "demo/voice"],
    ["图片反推提示词", "demo/image-to-prompt"], ["图片生成视频", "demo/movie"], ["文字生成视频", "demo/movie"]] as const) {
    query.value = term;
    await lookup.onsubmit({ preventDefault() {} });
    assert.deepEqual(results.children.map(row => row.children[0]?.textContent), [name], term);
  }
  Object.assign(items.at(-3)!, { type: "video", name: "kwaivgi/kling-video/demo", tags: ["image-to-video"] });
  for (const term of ["可灵图生视频", "可灵 图生视频", "快手可灵视频", "kwaivgi/kling-video/demo"]) {
    query.value = term;
    await lookup.onsubmit({ preventDefault() {} });
    assert.deepEqual(results.children.map(row => row.children[0]?.textContent), ["kwaivgi/kling-video/demo"], term);
  }
  for (const [term, type] of [["视频", "video"], ["图片模型", "image"], ["音频", "audio"]] as const) {
    Object.assign(items.at(-3)!, { type, name: "demo/neutral", tags: [] });
    query.value = term;
    await lookup.onsubmit({ preventDefault() {} });
    assert.ok(results.children.some(row => row.children[0]?.textContent === "demo/neutral"), term);
  }
  for (const [term, tag] of [["图像分割", "segmentation"], ["虚拟试衣", "virtual-try-on"],
    ["视角调整", "viewpoint-change"], ["扩图", "outpaint"]] as const) {
    Object.assign(items.at(-3)!, { type: "image", name: "demo/" + tag, tags: [tag] });
    items.at(-2)!.tags = ["part-segmentation", "audio-outpainting"];
    query.value = term;
    await lookup.onsubmit({ preventDefault() {} });
    assert.deepEqual(results.children.map(row => row.children[0]?.textContent), ["demo/" + tag], term);
  }
  for (const [term, tag] of [["音频降噪", "audio-denoising"], ["语音克隆", "voice-cloning"],
    ["音轨分离", "stem-separation"], ["视频配音", "dubbing"]] as const) {
    items.at(-1)!.tags = [tag];
    items.at(-2)!.tags = ["mentions " + tag];
    query.value = term;
    await lookup.onsubmit({ preventDefault() {} });
    assert.deepEqual(results.children.map(row => row.children[0]?.textContent), ["demo/voice"], term);
  }
  items.splice(-3);
  items.push({ ...items[0]!, name: "threads/web/search", vendor: "Threads", tags: ["exact phrase"] });
  query.value = "web search exa";
  await lookup.onsubmit({ preventDefault() {} });
  assert.equal(results.children.length, 1);
  assert.equal(results.children[0]?.children[0]?.textContent, "exa/search");
  items.pop();
  items.push({ ...items[0]!, name: "wechat-channels/v2/video-detail", type: "api" });
  for (const term of ["微信视频号", "视频号详情"]) {
    query.value = term;
    await lookup.onsubmit({ preventDefault() {} });
    assert.equal(results.children.length, 1);
    assert.equal(results.children[0]?.children[0]?.textContent, "wechat-channels/v2/video-detail");
  }
  items.pop();
  for (const name of ["amazon/reviews", "amazon-de/reviews", "etsy/reviews", "amazon/product-detail", "amazon/search-products"]) {
    items.push({ ...items[0]!, name, type: "api", tags: ["ecommerce"] });
  }
  for (const [term, name] of [["亚马逊 评论", "amazon/reviews"], ["亚马逊商品详情", "amazon/product-detail"],
    ["亚马逊商品搜索", "amazon/search-products"]] as const) {
    query.value = term;
    await lookup.onsubmit({ preventDefault() {} });
    assert.deepEqual(results.children.map(row => row.children[0]?.textContent), [name], term);
  }
  items.splice(-5);
  for (const [term, name] of [["网页全文", "exa/contents"], ["联网问答", "exa/answer"],
    ["谷歌地图 评论", "google-maps/reviews"], ["谷歌地图搜索", "google-maps/search"],
    ["商品搜索", "channel3/search"], ["跨平台商品搜索", "channel3/search"], ["必应 以图搜图", "bing/reverse-image"], ["谷歌识图", "google/lens"],
    ["Bing以图搜图", "bing/reverse-image"],
    ["必应视觉搜索", "bing/reverse-image"],
    ["Google 识图", "google/lens"],
    ["谷歌视觉搜索", "google/lens"],
    ["必应反向图片搜索", "bing/reverse-image"], ["谷歌反向图像搜索", "google/lens"],
    ["视频号 评论", "wechat-channels/v2/video-comments"], ["公众号文章搜索", "wechat-mp/article-search"]] as const) {
    items.push({ ...items[0]!, name, type: "api" });
    query.value = term;
    await lookup.onsubmit({ preventDefault() {} });
    assert.equal(results.children[0]?.children[0]?.textContent, name, term);
    items.pop();
  }
  const targetModel = "deepseek/deepseek-v4.1-flash";
  for (const name of ["deepseek/deepseek-chat", targetModel]) {
    const model = { ...items[0]!, name, type: "llm", display_name: "DeepSeek: DeepSeek V4.1 Flash" };
    items.push(model);
  }
  query.value = "DeepSeek V4.1 Flash";
  await lookup.onsubmit({ preventDefault() {} });
  assert.equal(results.children[0]?.children[0]?.textContent, targetModel);
  items.splice(-2);
  const eligible = items.find(item => item.name === "exa/search")!;
  const videos = [
    ["douyin/transcript", "Douyin", "Douyin Video Transcripts"],
    ["youtube/video-captions", "YouTube", "Video Captions"],
    ["youtube/video-captions-result", "YouTube", "Video Captions Job Result"],
    ["other/events-transcript", "Other", "Earnings call"],
    ["xiaohongshu/note-comment", "Xiaohongshu", "Note Comments"],
    ["xiaohongshu/search-note", "Xiaohongshu", "Note Search"],
    ["xiaohongshu/note-detail", "Xiaohongshu", "Note Details"],
    ["bilibili/video-caption", "Bilibili", "Video Captions"]
  ] as const;
  for (const [name, vendor, display_name] of videos) {
    items.push(Object.assign({}, eligible, { name, vendor, display_name, description: "Video transcript" }));
  }
  for (const [term, expected] of [["抖音视频转文字", [0]], ["YouTube字幕", [1]], ["视频提取字幕", [0, 1, 7]],
    ["ＹｏｕＴｕｂｅ 字幕", [1]], ["提取抖音视频字幕", [0]], ["extract YouTube subtitles", [1]],
    ["小红书笔记评论", [4]], ["小红书搜索笔记", [5]], ["小红书 笔记详情", [6]],
    ["抖音提取文案", [0]], ["提取抖音视频文案", [0]],
    ["YouTube 视频转录", [1]], ["transcribe YouTube video", [1]],
    ["transcribe a Bilibili video", [7]], ["transcribe videos", [0, 1, 7]],
    ["提取 B 站字幕", [7]], ["video to text", [0, 1, 7]], ['platform:"YouTube" 字幕', [1]]] as const) {
    query.value = term;
    await lookup.onsubmit({ preventDefault() {} });
    assert.deepEqual(results.children.map(row => row.children[0]?.textContent), expected.map(i => videos[i][0]), term);
  }
  items.splice(-videos.length);
  Object.assign(eligible, { vendor: "Douyin", price: { free_quota: true } });
  for (const term of ["免费ＡＰＩ", "Free quota APIs", "free API quota", "free quota", "Douyin free API allowance", "免费额度API", "免费配额", "免费 API 额度", "抖音免费配额API",
    "free APIs", "free data APIs", "free search API", "免费搜索接口", "免费 搜索 API", "免费数据接口", "免费 API", "免费接口", "free api exa", "免费API exa/search", "exa free APIs", "抖音 免费 API", "免费API抖音", "抖音免费API", "抖音免费接口", "免费额度抖音"]) {
    query.value = term;
    await lookup.onsubmit({ preventDefault() {} });
    assert.equal(results.children.length, 1, term);
    assert.ok(results.children[0]?.children.some(child =>
      child.href?.startsWith("../?model=exa%2Fsearch") && child.href.endsWith("#preview")));
    assert.equal(results.children[0]?.children[0]?.textContent, "exa/search");
    assert.ok(results.children[0]?.children.some(node => node.textContent.includes("适用共享免费额度，超额可能收费")));
    assert.match((nodes.get("notice") as Element).textContent, /sandbase balance/);
  }
  for (const marker of [{ status: "coming_soon" }, { tags: ["coming-soon"] }]) {
    items.push(Object.assign({}, eligible, { name: "douyin/preview" }, marker));
    query.value = "Douyin free API";
    await lookup.onsubmit({ preventDefault() {} });
    assert.deepEqual(results.children.map(row => row.children[0]?.textContent), ["exa/search"]);
    items.pop();
  }
  items.push({ ...eligible, name: "douyin/video-comments" },
    Object.assign({}, eligible, { name: "douyin/metrics", description: "Count video comments" }),
    Object.assign({}, eligible, { name: "other/video-comments", vendor: "Other", description: "Douyin" }));
  for (const term of ["抖音免费接口评论", "Douyin free API 视频评论", "抖音 免费 API 评论", "Douyin free API comments", "Douyin free API comment"]) {
    query.value = term;
    await lookup.onsubmit({ preventDefault() {} });
    assert.deepEqual(results.children.map(child => child.children[0]?.textContent), ["douyin/video-comments"]);
  }
  items.push(Object.assign({}, eligible, { name: "douyin/paid-comments", price: {} }));
  for (const term of ['platform:"Douyin" 评论', "抖音评论", "Douyin 评论", "评论 vendor:douyin", 'platform:"Douyin" comments']) {
    query.value = term;
    await lookup.onsubmit({ preventDefault() {} });
    assert.deepEqual(results.children.map(child => child.children[0]?.textContent),
      ["douyin/video-comments", "douyin/paid-comments"], term);
  }
  for (const id of ["hot-comment-tokens", "check-allow-comment-with-pic", "video-sub-comment", "item-report-comments"]) {
    items.push({ ...eligible, name: "douyin/" + id });
  }
  for (const [term, ids] of [
    ["抖音评论", ["video-comments", "paid-comments", "video-sub-comment", "item-report-comments"]],
    ["抖音评论回复", ["video-sub-comment"]],
    ["抖音评论热词", ["hot-comment-tokens"]]
  ] as const) {
    query.value = term;
    await lookup.onsubmit({ preventDefault() {} });
    assert.deepEqual(results.children.map(child => child.children[0]?.textContent), ids.map(id => "douyin/" + id), term);
  }
  items.splice(-8);
  for (const [vendor, term] of [["Bing Maps", "必应地图免费接口"], ["App Store", "免费额度苹果商店"],
    ["Toutiao", "今日头条免费API"]] as const) {
    eligible.vendor = vendor;
    query.value = term;
    await lookup.onsubmit({ preventDefault() {} });
    assert.equal(results.children.length, 1, term);
    assert.equal(results.children[0]?.children[0]?.textContent, "exa/search");
  }
  Object.assign(nodes.get("type")!, { options: [{ value: "" }] });
  eligible.vendor = "App Store";
  items.push({ ...eligible, name: "exa/other", vendor: "App store" });
  for (const term of ['platform:"App Store"', 'platform:"App Store" search',
    'https://sandbaseai.github.io/cli/catalog/#filters=q=platform%3A%22App%20Store%22']) {
    query.value = term;
    await lookup.onsubmit({ preventDefault() {} });
    assert.deepEqual(results.children.map(child => child.children[0]?.textContent), ["exa/search"]);
  }
  const choices = nodes.get("platform-choices") as Element;
  query.value = 'platform:"App Store" other';
  await lookup.onsubmit({ preventDefault() {} });
  assert.equal(results.children.length, 0);
  assert.deepEqual(choices.children.map(item => item.textContent), ["查看同名平台 App store (1)"]);
  await (choices.children[0] as unknown as { onclick(event: object): Promise<void> }).onclick({ preventDefault() {} });
  assert.equal(query.value, 'platform:"App store" other');
  assert.deepEqual(results.children.map(child => child.children[0]?.textContent), ["exa/other"]);
  assert.equal(choices.children.length, 0);
  query.value = 'platform:"APP STORE" search';
  await lookup.onsubmit({ preventDefault() {} });
  assert.deepEqual(choices.children.map(item => item.textContent), ["App Store", "App store"]);
  assert.equal(results.children.length, 0);
  items.pop();
  for (const term of ['platform:"app   STORE"', 'platform:"苹果商店" search']) {
    query.value = term;
    await lookup.onsubmit({ preventDefault() {} });
    assert.equal(choices.children.length, 0);
    assert.deepEqual(results.children.map(child => child.children[0]?.textContent), ["exa/search"]);
  }
  items.push({ ...eligible, name: "demo/other", vendor: "Other", tags: ["google", "amazon", "bing"] });
  for (const [term, vendor] of [["谷歌", "Google"], ["亚马逊", "Amazon"], ["必应", "Bing"], ["苹果商店", "App Store"]] as const) {
    eligible.vendor = vendor;
    query.value = term;
    await lookup.onsubmit({ preventDefault() {} });
    assert.deepEqual(results.children.map(child => child.children[0]?.textContent), ["exa/search"]);
    query.value = vendor;
    await lookup.onsubmit({ preventDefault() {} });
    assert.equal(results.children[0]?.children[0]?.textContent, "exa/search");
  }
  items.pop();
  eligible.vendor = "Douyin";
  items.push({ ...eligible, name: "demo/mention", vendor: "Other", tags: ["douyin"] });
  query.value = "Douyin free API";
  await lookup.onsubmit({ preventDefault() {} });
  assert.equal(results.children.length, 1);
  assert.equal(results.children[0]?.children[0]?.textContent, "exa/search");
  items.pop();
  const upscaleMention = { ...items[0]!, type: "image", name: "demo/upscale", description: "remove backgrounds", tags: ["upscaling"] };
  items.push({ ...items[0]!, type: "image", name: "demo/remove-bg", tags: ["image-to-image"] }, upscaleMention);
  for (const term of ["一键抠图", "去背景", "照片去背景", "background remover", "remove bg", "remove background"]) {
    query.value = term;
    await lookup.onsubmit({ preventDefault() {} });
    assert.equal(results.children.length, 1, term);
    assert.equal(results.children[0]?.children[0]?.textContent, "demo/remove-bg");
  }
  items.splice(-2);
  items.push({ ...items[0]!, type: "video", name: "pixelcut/video-background-removal", tags: ["background-removal"] },
    { ...items[0]!, type: "image", name: "pixelcut/image", tags: ["background-removal"] });
  for (const term of ["视频去背景", "视频抠像", "Pixelcut Video Background Removal", "remove background from video"]) {
    query.value = term;
    await lookup.onsubmit({ preventDefault() {} });
    assert.equal(results.children.length, 1, term);
    assert.equal(results.children[0]?.children[0]?.textContent, "pixelcut/video-background-removal");
  }
  items.splice(-2);
  const mesh = "tencent/hunyuan-3d/demo";
  items.push({ ...items[0]!, type: "image", name: mesh, tags: ["multiview-to-3d"] },
    { ...items[0]!, type: "image", name: "demo/motion", vendor: "multiview-to-3d", tags: ["text-to-3d", "character-animation"] });
  for (const term of ["混元 3D", "3D建模", "3D modeling", "多图转3D", "Hunyuan3D 3D建模", "混元3D建模", "腾讯混元 3D 建模", "Hunyuan 3D modeling"]) {
    query.value = term;
    await lookup.onsubmit({ preventDefault() {} });
    assert.equal(results.children.length, 1, term);
    assert.equal(results.children[0]?.children[0]?.textContent, mesh);
  }
  items.splice(-2);
  for (const type of ["image", "video"]) {
    items.push({ ...items[0]!, type, name: "demo/" + type, tags: ["upscaling"] });
  }
  items.push({ ...eligible, name: "bing/reverse-image", tags: [] },
    { ...eligible, name: "douyin/search/image-search", vendor: "visual search", tags: [] });
  for (const term of ["以图搜图", "反向图片搜索", "reverse image search", "visual search", "Search by image"]) {
    query.value = term;
    await lookup.onsubmit({ preventDefault() {} });
    assert.equal(results.children.length, 1);
    assert.equal(results.children[0]?.children[0]?.textContent, "bing/reverse-image");
  }
  items.push({ ...eligible, name: "1688/search/by-image", tags: [], vendor: "image-source-search" });
  for (const term of ["图片溯源", "find image source", "Bing 识图", "以图找同款", "search products by image"]) {
    query.value = term;
    await lookup.onsubmit({ preventDefault() {} });
    const expected = ["以图找同款", "search products by image"].includes(term) ? "1688/search/by-image" : "bing/reverse-image";
    assert.deepEqual(results.children.map(row => row.children[0]?.textContent), [expected], term);
  }
  items.pop();
  query.value = "免费画图";
  lookup.oninput({ target: query });
  assert.equal(results.children.length, 0, "editing a search must remove previous prices");
  assert.equal((nodes.get("more") as { hidden: boolean }).hidden, true);
  assert.match((nodes.get("notice") as Element).textContent, /重新搜索/);
  const requestModel = { hidden: true };
  nodes.set("request-model", requestModel);
  for (const term of ["免费画图", "unknown-model-123xyz"]) {
    query.value = term;
    await lookup.onsubmit({ preventDefault() {} });
    assert.equal(results.children.length, 0);
    assert.equal(requestModel.hidden, term === "免费画图");
    query.value = "绘图";
    lookup.oninput({ target: query });
    assert.equal(requestModel.hidden, true);
    assert.match((nodes.get("notice") as Element).textContent, /重新搜索/);
  }
  const missing = new Element();
  nodes.set("missing-inspect", missing);
  query.value = "us-regulations/cfr-structure";
  await lookup.onsubmit({ preventDefault() {} });
  assert.equal(missing.children[1]?.textContent, "sandbase inspect us-regulations/cfr-structure");
  for (const term of ["unknown-model-123xyz", "unknown/../private", "unknown/x;echo", "sk-private/secret"]) {
    query.value = term;
    await lookup.onsubmit({ preventDefault() {} });
    assert.equal(missing.children.length, 0, term);
  }
  items.push({ ...eligible, name: "demo/vector", type: "embedding", tags: [] },
    { ...eligible, name: "demo/audio-embeddings", type: "audio", tags: ["embedding"] });
  for (const term of ["文本向量", "向量模型", "语义搜索", "text embeddings", "semantic search", "demo embedding models"]) {
    query.value = term;
    await lookup.onsubmit({ preventDefault() {} });
    assert.deepEqual(results.children.map(child => child.children[0]?.textContent), ["demo/vector"]);
  }
  const compatible = { ...eligible, name: "other/vector", type: "embedding", description: "demo-compatible", tags: [] };
  items.push(compatible);
  query.value = "文本向量 demo";
  await lookup.onsubmit({ preventDefault() {} });
  assert.deepEqual(results.children.map(child => child.children[0]?.textContent), ["demo/vector"]);
  items.splice(-3);
  items.push({ ...eligible, name: "alibaba-com/image-search", tags: [] });
  query.value = "alibaba-com/image-search";
  await lookup.onsubmit({ preventDefault() {} });
  assert.ok(results.children[0]?.children.some(child => child.textContent.includes("5 MB")));
  items.splice(-3);
  for (const [term, first] of [["图片放大", "demo/image"], ["视频放大", "demo/video"],
    ["image super resolution", "demo/image"], ["video super-resolution", "demo/video"],
    ["图片超分", "demo/image"], ["图像放大", "demo/image"], ["视频超分辨率", "demo/video"],
    ["图片变清晰", "demo/image"], ["照片 画质增强", "demo/image"], ["视频画质修复", "demo/video"],
    ["photo upscaler", "demo/image"], ["video enhancer", "demo/video"],
    ["图片 放大", "demo/image"], ["upscale video", "demo/video"],
    ...["audio to text", "audio-to-text", "speech recognition", "语音转写", "语音转录", "音频转文本"]
      .map(term => [term, "demo/transcribe"] as const),
    ["speech to text", "demo/transcribe"], ["text to speech", "demo/audio"],
    ["画图", "demo/draw"], ["绘图", "demo/draw"], ["生图", "demo/draw"], ["AI绘画", "demo/draw"], ["AI画图", "demo/draw"],
    ["AI生图", "demo/draw"], ["AI绘图", "demo/draw"], ["绘画", "demo/draw"], ["作图", "demo/draw"], ["AI 绘画", "demo/draw"],
    ["生成图片", "demo/draw"], ["文生图", "demo/draw"], ["文字转语音", "demo/audio"],
    ["# Exa Search API: pricing, parameters and code examples", "exa/search"],
    ["# Exa Search API (exa/search): pricing, parameters and code examples", "exa/search"],
    ["Exa Search API", "exa/search"], ["Exa 搜索", "exa/search"], ["Exa联网搜索接口", "exa/search"],
    ["网页搜索接口", "exa/search"], ["网络搜索 API", "exa/search"], ["联网搜索API", "exa/search"],
    ["模型 ID：**`exa/search`**。", "exa/search"], ["「ｅｘａ／ｓｅａｒｃｈ」", "exa/search"],
    ["“exa/\u200bsearch”", "exa/search"], ["API ID: exa/search,", "exa/search"],
    ["[`exa/search`](../models/exa/search.md)", "exa/search"],
    ["[demo/chat:free](models/demo/chat~3Afree.md)", "demo/chat:free"],
    ["ｅｘａ／ｓｅａｒｃｈ", "exa/search"], ["exa/\u200bsearch", "exa/search"],
    ["Web search", "exa/search"], ["Web search API", "exa/search"],
    ["搜网页", "exa/search"], ["搜索网页", "exa/search"], ["联网搜索", "exa/search"],
    ["npx --registry=https://registry.npmjs.org -y @sandbaseai/cli@latest inspect exa/search --json", "exa/search"],
    ["npx -y @sandbaseai/cli@latest inspect exa/search --json", "exa/search"],
    ["https://sandbaseai.github.io/cli/zh/api-quota/?model=exa%2Fsearch", "exa/search"],
    ["https://sandbaseai.github.io/cli/zh/api-quota/?model=exa%2Fsearch&shell=cmd&client=codex&python=py&lang=go#remaining", "exa/search"],
    ["https://sandbaseai.github.io/cli/zh/api-quota/?model=exa%2Fsearch&shell=cmd&client=codex&python=py&lang=go#main", "exa/search"],
    ["https://sandbaseai.github.io/cli/zh/api-quota/?model=exa%2Fsearch&shell=cmd&client=codex&python=py&lang=go#http-503", "exa/search"],
    ["https://sandbaseai.github.io/cli/zh/api-quota/?model=exa%2Fsearch&shell=cmd&client=codex&python=py&lang=go#trace-reader", "exa/search"],
    ...["`exa/search`", '"exa/search"', "'exa/search'", "“exa/search”", "‘exa/search’", "「sandbase_exa_search」"]
      .map(term => [term, "exa/search"] as const),
    ["sandbase inspect exa/search", "exa/search"],
    ["py -3 examples/python/import_catalog.py --show sandbase_exa_search --json", "exa/search"],
    ["python3 examples/python/import_catalog.py --show exa/search --json", "exa/search"],
    ["sandbase inspect `\r\n  exa/search --json", "exa/search"],
    ["npx.cmd -y @sandbaseai/cli@latest llm --model demo/audio", "demo/audio"],
    ["sandbase llm opencode --model demo/audio --dry-run", "demo/audio"],
    ["sandbase llm --model demo/audio", "demo/audio"],
    ["sandbase inspect exa/search --client codex", "exa/search"],
    ["sandbase.cmd inspect --client=claude-code --name exa/search -j", "exa/search"],
    ["sandbase.cmd inspect --name exa/search -j", "exa/search"],
    ['sandbase inspect -n "exa/search" -j', "exa/search"],
    ["sandbase.cmd inspect --json --name='exa/search'", "exa/search"],
    ["npx -y @sandbaseai/cli@latest inspect -j -nexa/search", "exa/search"],
    ["npx.cmd --registry=https://registry.npmjs.org -y @sandbaseai/cli@latest inspect exa/search", "exa/search"],
    ["https://sandbaseai.github.io/cli/zh/?shell=cmd&client=codex&model=exa%2Fsearch&python=py#inspect", "exa/search"],
    ["sandbase inspect --name exa/search --json", "exa/search"],
    ["https://sandbaseai.github.io/cli/?model=exa%2Fsearch&input=12345&output=0#inspect", "exa/search"],
    ["https://sandbaseai.github.io/cli/?model=exa%2Fsearch#preview", "exa/search"],
    ["https://sandbaseai.github.io/cli/zh/?model=exa%2Fsearch&client=codex&python=py&shell=cmd#preview", "exa/search"],
    ["https://sandbaseai.github.io/cli/zh/?model=exa%2Fsearch#inspect", "exa/search"],
    ["https://github.com/sandbaseai/sandbase/blob/58410f894685e208cc0464e8b2973499026e33f4/docs/models/exa/search.md#pricing", "exa/search"],
    ["https://github.com/sandbaseai/sandbase/blob/main/catalog/models/exa/search.json#L1", "exa/search"],
    ["https://raw.githubusercontent.com/sandbaseai/sandbase/refs/heads/main/catalog/models/exa/search.json#L1", "exa/search"],
    ["https://www.sandbase.ai/apis/exa/search#pricing", "exa/search"],
    ["https://www.sandbase.ai/model/exa/search/", "exa/search"],
    ["docs/models/exa/search.md", "exa/search"], ["catalog/models/exa/search.json", "exa/search"],
    ["./docs/models/exa/search.md", "exa/search"], [".\\catalog\\models\\exa/search.json", "exa/search"],
    ["https://github.com/sandbaseai/sandbase/blob/main/docs/models/exa/search.md#pricing", "exa/search"],
    ["https://sandbaseai.github.io/cli/zh/text-cost/?model=exa%2Fsearch&input=1000&output=0#filter=exa&catalog=2026-12-28T00%3A45%3A04Z", "exa/search"],
    ["sandbase_demo_transcribe", "demo/transcribe"],
    ["sandbase inspect -n sandbase_demo_audio -j", "demo/audio"],
    ["sandbase_exa_search", "exa/search"]] as const) {
    query.value = term;
    await lookup.onsubmit({ preventDefault() {} });
    assert.equal(results.children[0]?.children[0]?.textContent, first);
    if (first === "exa/search") {
      assert.ok(results.children[0]?.children.some(child => child.href === "../api-quota/?model=exa%2Fsearch"));
    }
    if (term === "speech to text" || term === "text to speech") assert.equal(results.children.length, 1);
  }
  assert.deepEqual(requests, ["https://raw.githubusercontent.com/sandbaseai/sandbase/main/catalog/free.json",
    "https://raw.githubusercontent.com/sandbaseai/sandbase/main/catalog/index.json"]);

  assert.ok((nodes.get("notice") as Element).visible);

  items.push({ ...eligible, name: "other/web-search" });
  query.value = 'npx --registry=https://registry.npmjs.org -y @sandbaseai/cli@latest search "web search" -t api --vendor exa -l 3';
  await lookup.onsubmit({ preventDefault() {} });
  assert.equal(query.value, "web search vendor:exa");
  assert.equal(results.children.length, 1);
  assert.equal(results.children[0]?.children[0]?.textContent, "exa/search");
  items.pop();

  for (const command of ["sandbase discover --vendor exa --json",
    "sandbase discover \\\n  --vendor exa ^\r\n -t api",
    'sandbase search --client codex --vendor exa -t api -q "web search"',
    "npx -y @sandbaseai/cli@latest discover --vendor exa --client=claude-code --json",
    'sandbase search --vendor exa -j -l 3 -t api -q "web search"']) {
    query.value = command;
    await lookup.onsubmit({ preventDefault() {} });
    assert.equal(results.children.length, 1);
    assert.equal(results.children[0]?.children[0]?.textContent, "exa/search");
  }
  for (const command of ["sandbase search --vendor exa --vendor demo",
    "sandbase search exa --client codex --client=cursor", "sandbase search --client codex",
    "sandbase search exa --client", "sandbase search exa --client=bad/name", "sandbase search exa -l 1 --limit 2",
    "sandbase search -q exa extra", "sandbase discover --vendor", "sandbase search exa --unknown"]) {
    query.value = command;
    await lookup.onsubmit({ preventDefault() {} });
    assert.equal(results.children.length, 0, command);
  }

  for (const command of ['sandbase search "网页搜索" -t api -l 1',
    'npx -y @sandbaseai/cli@latest discover -q "网页搜索" --type api --limit 1 -j']) {
    query.value = command;
    await lookup.onsubmit({ preventDefault() {} });
    assert.equal(query.value, "网页搜索");
    assert.equal((nodes.get("type") as Element).value, "api");
    assert.equal(results.children.length, 1);
    assert.equal(results.children[0]?.children[0]?.textContent, "exa/search");
  }
  (nodes.get("type") as Element).value = "";
  query.value = 'sandbase search "exa" && echo private';
  await lookup.onsubmit({ preventDefault() {} });
  assert.equal(results.children.length, 0);
  assert.doesNotMatch((nodes.get("notice") as Element).textContent, /private/);

  const recovery = nodes.get("recover") as { hidden: boolean; onclick(event: object): Promise<void> };
  for (const typo of ["sandbase_exa_seach", "sandbase_exa_saerch", "exa/serch", "exa/serh", "exa/searrch", "exa/seorch", "exa/saerch", "eax/search", "EXXA/search"]) {
    query.value = typo;
    await lookup.onsubmit({ preventDefault() {} });
    assert.equal(results.children.length, 0);
    assert.equal(recovery.hidden, false);
    await recovery.onclick({ preventDefault() {} });
    assert.equal(query.value, "exa/search");
  }
  items.push({ ...eligible, name: "exa/draw12x" });
  query.value = "exa/drawx";
  await lookup.onsubmit({ preventDefault() {} });
  assert.equal(recovery.hidden, true, "do not fill in version numbers");
  items.pop();
  items.push({ ...eligible, name: "exa/sealch" });
  for (const typo of ["exa/seah", "exaa/serh", "exa/srh", "sandbase_exa_serh"]) {
    query.value = typo;
    await lookup.onsubmit({ preventDefault() {} });
    assert.equal(recovery.hidden, true, typo);
  }
  items.push({ ...eligible, name: "exa/seazh" });
  query.value = "exa/seah";
  await lookup.onsubmit({ preventDefault() {} });
  await recovery.onclick({ preventDefault() {} });
  assert.equal(query.value, "exa/seazh", "prefer a single edit over two omitted letters");
  items.pop();
  for (const value of ["sandbase_exa_seach", "sandbase_exb_search"]) {
    query.value = value;
    await lookup.onsubmit({ preventDefault() {} });
    assert.equal(recovery.hidden, true, value);
  }
  items.pop();
  items.push({ ...eligible, name: "wechat-mp/account-basic-info", tags: ["article", "search"] },
    { ...eligible, name: "wechat-mp/article-search" });
  query.value = "WeChat MP article search";
  await lookup.onsubmit({ preventDefault() {} });
  assert.equal(results.children[0]?.children[0]?.textContent, "wechat-mp/article-search");
  items.splice(-2);
  const originalVendor = eligible.vendor;
  eligible.vendor = "Exa";
  items.push({ ...eligible, vendor: "Google", name: "google/other" });
  for (const scoped of ['platform:"Google" exa/serch', "exa/serch vendor:google"]) {
    query.value = scoped;
    await lookup.onsubmit({ preventDefault() {} });
    assert.equal(recovery.hidden, true, scoped);
  }
  for (const scoped of ['platform:"Exa" exa/serch', "exa/serch vendor:exa", 'platform:"Exa" exa/serch vendor:exa']) {
    query.value = scoped;
    await lookup.onsubmit({ preventDefault() {} });
    assert.equal(recovery.hidden, false, scoped);
    await recovery.onclick({ preventDefault() {} });
    assert.equal(query.value, scoped.replace("serch", "search"));
    assert.equal(results.children[0]?.children[0]?.textContent, "exa/search");
  }
  items.pop();
  eligible.vendor = originalVendor;
  for (const name of ["eax/other", "eaz/search"]) {
    items.push({ ...items[0]!, name });
    query.value = "eax/search";
    await lookup.onsubmit({ preventDefault() {} });
    assert.equal(recovery.hidden, true, "respect existing vendors and avoid ambiguous corrections");
    items.pop();
  }
  items.push({ ...items[0]!, name: "exa/serrch" });
  query.value = "exa/serch";
  await lookup.onsubmit({ preventDefault() {} });
  assert.equal(recovery.hidden, true, "two nearby IDs should not produce one correction");
  items.pop();
  query.value = "demo/cht:free";
  await lookup.onsubmit({ preventDefault() {} });
  await recovery.onclick({ preventDefault() {} });
  assert.equal(query.value, "demo/chat:free");
  const freeFilter = nodes.get("free") as { checked: boolean };
  assert.equal(freeFilter.checked, true);
  const selectedType = nodes.get("type") as Element;
  Object.assign(selectedType, { options: [{ value: "" }, { value: "llm" }] });
  const link = "https://sandbaseai.github.io/cli/zh/catalog/#filters=q=demo&type=llm&free=1&limit=3";
  query.value = link;
  await lookup.onsubmit({ preventDefault() {} });
  assert.equal(query.value, "demo");
  assert.equal(selectedType.value, "llm");
  assert.equal(freeFilter.checked, true);
  assert.equal(results.children.length, 1);
  const comparison = "https://sandbaseai.github.io/cli/text-cost/?input=32000&output=0&private=omit#compare&filter=qwen";
  query.value = comparison;
  await lookup.onsubmit({ preventDefault() {} });
  assert.equal((nodes.get("open-comparison") as Element).href, "../text-cost/?input=32000&output=0#compare&filter=qwen");
  assert.equal(results.children.length, 1);
  query.value = comparison.replace("input=", "model=demo%2Fqwen&input=");
  await lookup.onsubmit({ preventDefault() {} });
  assert.equal((nodes.get("open-comparison") as Element).href, "../text-cost/?model=demo%2Fqwen&input=32000&output=0#compare&filter=qwen");
  for (const invalid of [comparison.replace("input=", "model=demo/other&input="),
    comparison.replace("input=", "model=a/qwen&model=b/qwen&input="), comparison.replace("qwen", ""), comparison.replace("filter=", "fitler=")]) {
    query.value = invalid;
    await lookup.onsubmit({ preventDefault() {} });
    assert.equal((nodes.get("filter-error") as { hidden: boolean }).hidden, false);
  }
  query.value = comparison.replace("output=0", "output=0&output=3");
  await lookup.onsubmit({ preventDefault() {} });
  assert.equal((nodes.get("comparison-notice") as { hidden: boolean }).hidden, true);
  assert.equal((nodes.get("filter-error") as { hidden: boolean }).hidden, false);
  query.value = link + "&limit=2";
  await lookup.onsubmit({ preventDefault() {} });
  assert.equal((nodes.get("filter-error") as { hidden: boolean }).hidden, false);
  assert.equal(results.children.length, 1);
  assert.ok(requests.every(url => !url.includes("#filters=")));
  selectedType.value = "api";
  query.value = "exa/search";
  await lookup.onsubmit({ preventDefault() {} });
  assert.match((nodes.get("notice") as Element).textContent, /free_api_quota\.remaining/);
  assert.equal(freeFilter.checked, true);
  assert.equal(results.children.length, 0);
  freeFilter.checked = false;
  selectedType.value = "video";
  query.value = "图片放大";
  await lookup.onsubmit({ preventDefault() {} });
  assert.equal(recovery.hidden, false);
  await recovery.onclick({ preventDefault() {} });
  assert.equal(selectedType.value, "image");
  assert.equal(results.children[0]?.children[0]?.textContent, "demo/image");
  assert.equal(recovery.hidden, true);
  assert.equal((nodes.get("filter-label") as Element).textContent, "筛选 · image");
  const clearFilters = nodes.get("clear-filters") as { onclick(): void; hidden: boolean };
  assert.equal(clearFilters.hidden, false);
  clearFilters.onclick();
  assert.equal(selectedType.value, "");
  assert.equal(query.value, "图片放大");
  assert.equal(clearFilters.hidden, true);
  assert.equal((nodes.get("filter-label") as Element).textContent, "类型、价格排序与免费筛选");
  const priorSort = new Element();
  priorSort.value = "input";
  nodes.set("price-sort", priorSort);
  Object.assign(eligible, { price: { free_quota: true, usd_per_call: 0 } });
  Object.assign(selectedType, { options: [{ value: "" }, { value: "llm" }, { value: "api", textContent: "数据 API" }] });
  items.push({ ...eligible, vendor: "Douyin", name: "douyin/video-comments" });
  for (const term of ['platform:"Douyin"', "抖音", "douyin"]) {
    query.value = term;
    selectedType.value = "api";
    freeFilter.checked = true;
    await lookup.onsubmit({ preventDefault() {} });
    assert.equal(recovery.hidden, false);
    assert.match((nodes.get("recover") as Element).textContent, /Douyin.*共享额度/);
    await recovery.onclick({ preventDefault() {} });
    assert.equal(query.value, 'platform:"Douyin" 免费 API');
    assert.equal(freeFilter.checked, false);
    assert.equal(selectedType.value, "api");
    assert.equal(priorSort.value, "");
    assert.ok(results.children.some(row => row.children[0]?.textContent === "douyin/video-comments"));
  }
  query.value = "";
  freeFilter.checked = true;
  await lookup.onsubmit({ preventDefault() {} });
  assert.match((nodes.get("recover") as Element).textContent, /所有平台/);
  await recovery.onclick({ preventDefault() {} });
  assert.equal(query.value, "免费 API");
  assert.equal(freeFilter.checked, false);
  assert.equal(selectedType.value, "api");
  for (const term of ["Douyin free API", "抖音免费接口评论"]) {
    query.value = term;
    freeFilter.checked = term.startsWith("Douyin");
    selectedType.value = freeFilter.checked ? "api" : "video";
    priorSort.value = freeFilter.checked ? "call" : "input";
    await lookup.onsubmit({ preventDefault() {} });
    assert.equal(recovery.hidden, false);
    await recovery.onclick({ preventDefault() {} });
    assert.equal(query.value, term);
    assert.equal(selectedType.value, "api");
    assert.equal(freeFilter.checked, false);
    assert.equal(priorSort.value, term.startsWith("Douyin") ? "call" : "");
    assert.ok(results.children.some(row => row.children[0]?.textContent === "douyin/video-comments"));
  }
  items.pop();
  for (const unit of ["input", "call"]) {
    selectedType.value = "video";
    priorSort.value = unit;
    query.value = "exa/search";
    await lookup.onsubmit({ preventDefault() {} });
    assert.equal(recovery.hidden, false);
    assert.match((nodes.get("recover") as Element).textContent, /切换到数据 API/);
    assert.equal(selectedType.value, "video");
    await recovery.onclick({ preventDefault() {} });
    assert.equal(selectedType.value, "api");
    assert.equal(query.value, "exa/search");
    assert.equal(priorSort.value, unit === "input" ? "" : "call");
    assert.equal(results.children[0]?.children[0]?.textContent, query.value);
    selectedType.value = "";
    priorSort.value = unit;
    query.value = "exa/serch vendor:exa";
    await lookup.onsubmit({ preventDefault() {} });
    assert.equal(recovery.hidden, false);
    assert.equal((nodes.get("recover") as Element).textContent.includes("取消价格排序"), unit === "input");
    assert.equal(priorSort.value, unit);
    await recovery.onclick({ preventDefault() {} });
    assert.equal(query.value, "exa/search vendor:exa");
    assert.equal(priorSort.value, unit === "input" ? "" : "call");
    assert.equal(results.children[0]?.children[0]?.textContent, "exa/search");
  }
  priorSort.value = "input";
  selectedType.value = "video";
  freeFilter.checked = true;
  await lookup.onsubmit({ preventDefault() {}, submitter: { value: "free API" } });
  assert.equal(selectedType.value, "");
  assert.equal(freeFilter.checked, false);
  assert.equal(priorSort.value, "");
  assert.equal(results.children[0]?.children[0]?.textContent, "exa/search");
  query.value = "py -3 examples/python/import_catalog.py --type llm --free-only --limit 1 --price-sort input";
  await lookup.onsubmit({ preventDefault() {} });
  assert.equal(freeFilter.checked, true);
  assert.equal(selectedType.value, "llm");
  assert.equal(priorSort.value, "input");
  assert.equal(query.value, "");
  for (const invalid of ["--free-only --remote", "--type llm --type api", "--limit 3", "--free-only --limit 0",
    "--type all", "--price-sort cost", "--free-only --free-only"]) {
    query.value = "python3 examples/python/import_catalog.py " + invalid;
    await lookup.onsubmit({ preventDefault() {} });
    assert.equal(results.children.length, 0, invalid);
  }
  for (const command of ["python3 examples/python/import_catalog.py --show exa/search --json",
    "py -3 examples/python/import_catalog.py --show exa/search",
    "py -3 -I examples/python/check_example.py exa/search --language go",
    "py -3 -I examples/python/check_example.py sandbase_exa_search --language go",
    "python3 -I examples/python/check_example.py exa/search",
    "https://sandbaseai.github.io/cli/zh/sdk-offline/?model=exa%2Fsearch&lang=js#examples",
    'python3 examples/python/import_catalog.py --search "web search exa" --limit 3',
    "sandbase inspect exa/search", "https://sandbaseai.github.io/cli/zh/api-quota/?model=exa%2Fsearch",
    "https://sandbaseai.github.io/cli/api-quota/?model=exa%2Fsearch#eligibility",
    'sandbase.cmd search "web search" --vendor exa -t api',
    'npx.cmd -y @sandbaseai/cli@latest discover "web search" --vendor exa -t api',
    'sandbase search "web search" --vendor exa -t api']) {
    selectedType.value = "llm";
    freeFilter.checked = true;
    priorSort.value = "input";
    query.value = command;
    await lookup.onsubmit({ preventDefault() {} });
    assert.equal(freeFilter.checked, false);
    assert.equal(priorSort.value, "");
    assert.equal(selectedType.value, command.endsWith("-t api") ? "api" : "");
    assert.equal(results.children[0]?.children[0]?.textContent, "exa/search");
  }
  for (const extra of [" --language ruby", " --language go --language js", " && echo test"]) {
    query.value = "py -3 -I examples/python/check_example.py exa/search" + extra;
    await lookup.onsubmit({ preventDefault() {} });
    assert.equal(results.children.length, 0);
  }
  for (const extra of [" --remote", " && echo test", " --show demo/tool"]) {
    query.value = "py -3 examples/python/import_catalog.py --show exa/search --json" + extra;
    await lookup.onsubmit({ preventDefault() {} });
    assert.equal(results.children.length, 0);
  }
  const media = ["audio", "image", "video"];
  for (const kind of media) items.push({ ...eligible, name: "media/" + kind, type: kind, tags: [] });
  for (const kind of ["multimodal", ...media]) {
    query.value = "sandbase search --vendor media -t " + kind;
    await lookup.onsubmit({ preventDefault() {} });
    assert.equal(selectedType.value, kind);
    assert.deepEqual(results.children.map(row => row.children[0]?.textContent),
      (kind === "multimodal" ? media : [kind]).map(name => "media/" + name));
  }
  items.splice(-3);
  items.push({ ...eligible, name: "demo/vector", type: "embedding" });
  for (const command of ["npx --registry=https://registry.npmjs.org -y @sandbaseai/cli@latest search -t embedding",
    "sandbase.cmd discover --type=embedding -j", "sandbase search -tembedding --limit=1"]) {
    query.value = command;
    await lookup.onsubmit({ preventDefault() {} });
    assert.equal(query.value, "");
    assert.equal(selectedType.value, "embedding");
    assert.deepEqual(results.children.map(row => row.children[0]?.textContent), ["demo/vector"]);
  }
  for (const args of ["--json", "-l 1", "-t api --type=embedding", "--type=unknown", "-t api && echo private"]) {
    query.value = "sandbase search " + args;
    await lookup.onsubmit({ preventDefault() {} });
    assert.equal(results.children.length, 0);
  }
  items.pop();
  selectedType.value = "";
  nodes.delete("price-sort");

  const conditional = { ...items[0]!, name: "demo/conditional", type: "video",
    input_rules: [{ en: "Provide prompt or draft_id", zh: "提供 prompt 或 draft_id" }] };
  items.push(conditional);
  query.value = conditional.name;
  await lookup.onsubmit({ preventDefault() {} });
  assert.ok(results.children[0]!.children.some(child => child.textContent === "提供 prompt 或 draft_id"));
  items.pop();

  const fieldRequests: string[] = [];
  let finishFirst!: (value: Response) => void;
  let firstSignal: AbortSignal | undefined;
  runInNewContext(script, { ...context, fetch: async (url: string, options: RequestInit) => {
    fieldRequests.push(url);
    if (fieldRequests.length === 2) {
      firstSignal = options.signal ?? undefined;
      return new Promise<Response>(resolve => { finishFirst = resolve; });
    }
    if (url.endsWith("/index.json")) return Response.json({generated_at: "now", models: [{
      ...items[0], name: "demo/batch", required_inputs: ["targets", "cookie", "audio", "images", "video"], record: "catalog/models/demo/batch.json"
    }]});
    return Response.json({name: "demo/batch", input_schema: {required: ["targets", "cookie", "audio", "images", "video"], properties: {
      images: {type: "array", description: "Up to 3 images."},
      video: {type: "string", description: "MP4 or MOV."},
      audio: {type: "string", description: "MP3 up to 250 MB."}, cookie: {type: "string", example: "private"}, duration: {type: "number", multipleOf: 0.5, minimum: 2, maximum: 10, default: 5, description: "Seconds.", enum: [3, 4, 5, 6, 7, 8, 9, 10]},
      human_image_url: {type: "string", description: "Person photo."},
      garment_image_url: {type: "string", description: "Garment photo."},
      model_url: {type: "string", description: "Only GLB."},
      url: {type: "string", description: "Generic webpage."},
      generate_audio: {type: "boolean", default: false, description: "Toggle audio."},
      resolution: {default: "720p", enum: ["720p", "1080p"]},
      max_price: {default: 0, example: 3}, min_price: {default: false, example: false}, price_unit: { default: "USD", enum: ["USD", "EUR", "JPY", "CNY", "GBP", "CAD", "AUD"] }, sort_order: {default: "x".repeat(81)}, max_items: {default: null},
      targets: {type: "array", minItems: 1, maxItems: 50, items: {type: "object", required: ["url"]}}
    }}});
  }});
  query.value = "demo/batch";
  await lookup.onsubmit({ preventDefault() {} });
  assert.ok(results.children[0]!.children.some(child => child.textContent.includes("会话 Cookie")));
  const fields = results.children[0]!.children.at(-1)!.children;
  assert.equal(fieldRequests.length, 1);
  const load = fields[1] as unknown as { onclick(): Promise<void>; textContent: string };
  const first = load.onclick();
  assert.equal(load.textContent, "停止等待");
  await load.onclick();
  assert.ok(firstSignal?.aborted);
  const status = fields[2]!.children[0]!;
  const content = fields[2]!.children[1]!;
  assert.match(status.textContent, /已停止等待/);
  await load.onclick();
  finishFirst(Response.json({ name: "stale" }));
  await first;
  assert.equal(status.textContent, "必填字段 5 项 · 其他字段 12 项");
  assert.equal(load.textContent, "收起参数");
  assert.equal(Reflect.get(load, "ariaLabel"), "收起参数 · demo/batch");
  const beforeToggle = fieldRequests.length;
  await load.onclick();
  assert.equal(load.textContent, "展开参数");
  assert.equal(Reflect.get(load, "ariaLabel"), "展开参数 · demo/batch");
  assert.equal(Reflect.get(content, "hidden"), true);
  assert.equal(Reflect.get(load, "aria-expanded"), "false");
  await load.onclick();
  assert.equal(Reflect.get(content, "hidden"), false);
  assert.equal(Reflect.get(load, "aria-expanded"), "true");
  assert.equal(fieldRequests.length, beforeToggle);
  assert.equal(fieldRequests[1], "https://raw.githubusercontent.com/sandbaseai/sandbase/main/catalog/models/demo/batch.json");
  const fieldText = (node: Element) => node.children.map(child => child.textContent).join(" · ");
  const copyKey = content.children[0]!.children.at(-1)!;
  assert.equal(Reflect.get(copyKey, "ariaLabel"), "复制 · targets · demo/batch");
  await (copyKey as unknown as { onclick(): Promise<void> }).onclick();
  assert.equal(copied.at(-1), "targets");
  assert.equal(copyKey.textContent, "已复制");
  assert.match(fieldText(content.children[0]!), /targets · array<object> · 每项必填 url · 元素个数 1–50.*JSON 方括号/);

  assert.match(fieldText(content.children[2]!), /音频要求（原文）：MP3 up to 250 MB/);
  assert.match(fieldText(content.children[3]!), /图片要求（原文）：Up to 3 images/);
  assert.match(fieldText(content.children[4]!), /视频要求（原文）：MP4 or MOV/);
  const optional = content.children[5]!;
  assert.match(optional.children[0]!.textContent, /其他参数/);
  assert.equal(Reflect.get(optional.children[0]!, "ariaLabel"), optional.children[0]!.textContent + " · demo/batch");
  const filter = optional.children[1]!.children[0]! as unknown as { value: string; oninput(): void };
  const offlineFields = optional.children[2]!;
  const correction = optional.children[3]! as unknown as { hidden: boolean; value: string; onclick(): void };
  const otherFields = optional.children.slice(4);
  const unitField = otherFields.find(field => field.children[0]?.textContent === "price_unit")!;
  const unitChoice = unitField.children.find(node => node.children.length > 0)!.children[0]!;
  assert.equal(Reflect.get(unitChoice, "ariaLabel"), "允许值 (7) · price_unit · demo/batch");
  assert.equal(content.children[1]!.children.length, 3);
  for (const [pos, expected] of [[7, '{"max_price":3}'], [8, '{"min_price":false}']] as const) {
    const example = otherFields[pos]!.children.at(-2)!;
    assert.equal(example.children[0]!.textContent, "此字段的 JSON 示例");
    await Reflect.get(example.children[2]!, "onclick")();
    assert.equal(copied.at(-1), expected);
  }
  assert.match(fieldText(otherFields[7]!), /默认值 0/);
  assert.match(fieldText(otherFields[8]!), /默认值 false/);
  assert.match(fieldText(unitField), /默认值 "USD"/);
  assert.equal(otherFields[10]!.children[2]!.children[1]!.textContent, JSON.stringify("x".repeat(81)));
  assert.doesNotMatch(fieldText(otherFields[11]!), /默认值/);
  const visibleFields = () => otherFields.filter(row => !Reflect.get(row, "hidden")).map(row => row.children[0]!.textContent);
  filter.value = "tragets";
  filter.oninput();
  assert.equal(correction.value, "targets");
  filter.value = "targets";
  filter.oninput();
  assert.match(optional.children[1]!.children[1]!.textContent, /匹配 1 \/ 17 项.*上方必填项：targets/);
  assert.equal(Reflect.get(offlineFields, "hidden"), false);
  assert.match(offlineFields.children[2]!.textContent, /--field targets --json/);
  assert.deepEqual(visibleFields(), []);
  filter.value = "maxprcie";
  filter.oninput();
  assert.equal(correction.hidden, false);
  assert.equal(correction.value, "max_price");
  assert.equal(Reflect.get(correction, "ariaLabel"), "改用 max_price · demo/batch");
  assert.equal(Reflect.get(offlineFields, "hidden"), true);
  assert.deepEqual(visibleFields(), []);
  Reflect.set(filter, "focus", () => {});
  correction.onclick();
  assert.deepEqual(visibleFields(), ["max_price"]);
  assert.equal(correction.hidden, true);
  filter.value = "MAX-Price";
  filter.oninput();
  assert.deepEqual(visibleFields(), ["max_price"]);
  assert.equal(Reflect.get(offlineFields, "hidden"), false);
  assert.equal(Reflect.get(correction, "ariaLabel"), "");
  assert.equal(Reflect.get(offlineFields.children[0]!, "ariaLabel"), "离线查看匹配字段 · demo/batch");
  await (offlineFields.children.at(-1) as unknown as { onclick(): Promise<void> }).onclick();
  assert.equal(copied.at(-1), "python3 examples/python/import_catalog.py --show demo/batch --field maxprice --json");
  filter.value = "unmatched";
  filter.oninput();
  assert.equal(visibleFields().length, 0);
  assert.equal(Reflect.get(offlineFields, "hidden"), true);
  filter.value = "";
  filter.oninput();
  assert.equal(visibleFields().length, 12);
  assert.match(fieldText(otherFields[0]!), /duration.*0\.5.*2–10/);

  assert.match(fieldText(otherFields[1]!), /人物照片网址.*Person photo/);
  assert.match(fieldText(otherFields[2]!), /服装照片网址.*Garment photo/);
  assert.match(fieldText(otherFields[3]!), /3D 模型文件.*Only GLB/);
  assert.doesNotMatch(fieldText(otherFields[4]!), /图片直链|Generic webpage/);
  assert.match(fieldText(otherFields[0]!), /默认值 5.*允许值.*10.*Seconds/);
  assert.match(fieldText(otherFields[5]!), /生成音频.*默认值 false.*Toggle audio/);
  assert.match(fieldText(otherFields[6]!), /resolution.*enum.*分辨率.*默认值 "720p".*1080p/);
  {
    const name = "google-hotels/search";
    const required = ["check_in_date", "check_out_date"];
    const properties = { check_in_date: { example: "2020-01-01" }, check_out_date: { example: "2020-01-02" } };
    class FixedDate extends Date {
      constructor(value?: number) { super(value ?? new Date(2027, 11, 18, 23).getTime()); }
    }
    runInNewContext(script, { ...context, Date: FixedDate, fetch: async (url: string) => Response.json(url.endsWith("/index.json")
      ? { generated_at: "now", models: [{ ...items[0], name, required_inputs: required, record: "catalog/models/google-hotels/search.json" }] }
      : { name, input_schema: { required, properties } }) });
    query.value = name;
    await lookup.onsubmit({ preventDefault() {} });
    const panel: Element[] = results.children[0]!.children.at(-1)!.children;
    await Reflect.get(panel[1]!, "onclick")();
    const rows: Element[] = panel[2]!.children[1]!.children;
    await Reflect.get(rows[0]!.children.at(-1)!, "onclick")();
    assert.equal(copied.at(-1), '{"check_in_date":"2028-01-01","check_out_date":"2028-01-04"}');
    await Reflect.get(rows[1]!.children.at(-2)!.children.at(-1)!, "onclick")();
    assert.equal(copied.at(-1), '{"check_in_date":"2028-01-01"}');
  }
  for (const second of ["limit", "cookie", "missing"]) {
    const name = "demo/combined";
    const required = ["tags", second];
    const properties = { tags: { example: ["coffee"] }, [second]: second === "missing" ? {} : { example: 0 }, optional: { example: 5 } };
    runInNewContext(script, { ...context, fetch: async (url: string) => Response.json(url.endsWith("/index.json")
      ? { generated_at: "now", models: [{ ...items[0], name, required_inputs: required, record: "catalog/models/demo/combined.json" }] }
      : { name, input_schema: { required, properties } }) });
    query.value = name;
    await lookup.onsubmit({ preventDefault() {} });
    const panel: Element[] = results.children[0]!.children.at(-1)!.children;
    await Reflect.get(panel[1]!, "onclick")();
    const first: Element = panel[2]!.children[1]!.children[0]!;
    if (second === "limit") {
      assert.equal(first.children[0]!.textContent, "全部必填字段的 JSON 示例");
      await Reflect.get(first.children.at(-1)!, "onclick")();
      assert.equal(copied.at(-1), '{"tags":["coffee"],"limit":0}');
    } else assert.equal(first.children[0]!.textContent, "tags");
  }
  for (const requiredOnly of [true, false]) {
    const name = "demo/short";
    const required = ["query"];
    const properties = requiredOnly ? { query: {} } : { query: {}, limit: {} };
    runInNewContext(script, { ...context, fetch: async (url: string) => Response.json(url.endsWith("/index.json")
      ? { generated_at: "now", models: [{ ...items[0], name, required_inputs: required, record: "catalog/models/demo/short.json" }] }
      : { name, input_schema: { required, properties } }) });
    const key = requiredOnly ? "query" : "limit";
    const python = requiredOnly ? "py -3" : "python3";
    query.value = python + " examples/python/import_catalog.py --show sandbase_demo_short --field " + key + " --json";
    await lookup.onsubmit({ preventDefault() {} });
    const panel: Element[] = results.children[0]!.children.at(-1)!.children;
    await Reflect.get(panel[1]!, "onclick")();
    const rows: Element[] = panel[2]!.children[1]!.children;
    const label: Element = requiredOnly ? rows[1]! : rows[1]!.children[1]!;
    assert.equal(Reflect.get(label.children[0]!, "value"), key);
    const offline = requiredOnly ? rows[2]! : rows[1]!.children[2]!;
    assert.equal(offline.children[2]!.textContent,
      python + " examples/python/import_catalog.py --show demo/short --field " + key + " --json");
    if (!requiredOnly) assert.equal(Reflect.get(rows[1]!, "open"), true);
  }
  const pages = Array.from({ length: 31 }, (_, i) => ({ ...items[0], name: "demo/page-" + i }));
  runInNewContext(script, { ...context, fetch: async () => Response.json({ generated_at: "now", models: pages }) });
  query.value = "demo/page";
  await lookup.onsubmit({ preventDefault() {} });
  const more = nodes.get("more") as { onclick(): void; hidden: boolean };
  let edits = 0;
  const editAction = nodes.get("edit")!;
  const originalClick = Reflect.get(editAction, "click");
  Object.assign(editAction, { click() { edits++; } });
  const keydown = Reflect.get(results, "onkeydown");
  const escape = { key: "Escape", target: {}, preventDefault() {} };
  for (const change of [{ key: "Enter" }, { ctrlKey: true }, { isComposing: true },
    { defaultPrevented: true }, { target: { closest: () => true } }]) {
    keydown({ ...escape, ...change });
  }
  assert.equal(edits, 0);
  keydown(escape);
  assert.equal(edits, 1);
  Reflect.set(editAction, "click", originalClick);
  const skip = nodes.get("skip-results") as Element & { onclick(): void; hidden: boolean };
  skip.textContent = "跳至“显示更多”";
  assert.equal(skip.hidden, false);
  skip.onclick();
  assert.equal(focused, more);
  for (const first of [15, 30]) {
    assert.equal(results.children.length, first);
    more.onclick();
    const next = results.children[first]!.children[0]!;
    assert.equal(focused, next);
    assert.equal(next.visible, true);
    assert.equal(more.hidden, first === 30);
    const shortcut = results.children[first]!.children[1]! as Element & { onclick(): void };
    assert.match(shortcut.textContent, first === 30 ? /修改搜索/ : /显示更多/);
    shortcut.onclick();
    assert.equal(focused, first === 30 ? nodes.get("edit-end") : more);
  }

  const priced = [
    { name: "demo/single", price: { usd_from: 0.1, usd_to: 0.1 } },
    { name: "demo/range", price: { usd_from: 0.2, usd_to: 0.8 } },
    { name: "demo/reference", price: { usd_reference: 0.04 } }
  ].map(row => ({ ...items[0], ...row }));
  runInNewContext(script, { ...context, fetch: async () => Response.json({ generated_at: "now", models: priced }) });
  query.value = "demo";
  await lookup.onsubmit({ preventDefault() {} });
  assert.match((nodes.get("notice") as Element).textContent, /实际费用可能高于最高示例价/);
  const labels = results.children.map(row => row.children[2]?.textContent);
  assert.deepEqual(labels, ["llm · Demo · 示例价格 $0.1", "llm · Demo · 示例价格 $0.2–$0.8", "llm · Demo · 参考价格 $0.04（实际费用可能不同）"]);

  for (const [model, method] of [["formula", "按公式计费"], ["usage_based", "按用量计费"]] as const) {
    const api = { ...items[0], name: "demo/metered", type: "api", price: { model, usd_reference: 0.0009 } };
    runInNewContext(script, { ...context, fetch: async () => Response.json({ generated_at: "now", models: [api] }) });
    await lookup.onsubmit({ preventDefault() {} });
    assert.deepEqual(results.children[0]?.children[3]?.children.map(node => node.textContent), [method, "参考价 $0.0009"]);
  }

  const sort = new Element();
  nodes.set("price-sort", sort);
  const prices = [
    { usd_per_call: 1 }, { usd_per_call: 0 }, { usd_per_call: 1 }, { usd_reference: 0.01 },
    { usd_per_million_tokens: { input: 0.2, output: 4 }, text_tiers: [[0, 0.2, 4], [32000, 1, 6]] }, { usd_per_million_tokens: { input: 1, output: 0 } },
    { usd_from: 0, usd_to: 3 }, { usd_per_call: -1 }, { usd_per_call: false },
    { usd_per_million_tokens: { input: 0, output: 0 }, usd_from: 0.04, usd_to: 0.04 },
  ];
  const units = prices.map((price, i) => ({ ...items[0], name: "demo/" + i, price }));
  units[units.length - 1]!.type = "audio";
  runInNewContext(script, { ...context, fetch: async () => Response.json({ generated_at: "now", models: units }) });
  for (const [unit, ids] of [["call", [1, 0, 2]], ["input", [4, 5]], ["output", [5, 4]]] as const) {
    sort.value = unit;
    await lookup.onsubmit({ preventDefault() {} });
    assert.deepEqual(results.children.map(row => row.children[0]?.textContent), ids.map(id => "demo/" + id));
    if (unit !== "call") {
      for (const [i, id] of ids.entries()) {
        assert.ok(results.children[i]!.children.some(el => el.href === "../text-cost/?model=demo%2F" + id + "&input=1000&output=200"));
      }
      assert.match((nodes.get("notice") as Element).textContent, /按基础档单价排序/);
      assert.ok(results.children[unit === "input" ? 0 : 1]!.children.some(el => el.textContent?.includes?.("32,000 token 起 · 1 / 6")));
    }
    assert.ok((nodes.get("notice") as Element).textContent.includes("已排除 " + (prices.length - ids.length)));
  }
  assert.equal(recovery.hidden, false);
  assert.ok((nodes.get("recover") as Element).textContent.includes("全部 " + units.length + " 条"));
  await recovery.onclick({ preventDefault() {} });
  assert.equal(sort.value, "");
  assert.equal(recovery.hidden, true);
  assert.equal(results.children.length, units.length);
  assert.equal(results.children.at(-1)?.children[2]?.textContent, "audio · Demo · 示例价格 $0.04");

  const preview = { ...units[1], name: "demo/preview", status: "coming_soon" };
  runInNewContext(script, { ...context, fetch: async () => Response.json({ generated_at: "now", models: [preview, units[0]] }) });
  sort.value = "call";
  await lookup.onsubmit({ preventDefault() {} });
  assert.deepEqual(results.children.map(row => row.children[0]?.textContent), ["demo/0"]);
  query.value = preview.name;
  await lookup.onsubmit({ preventDefault() {} });
  assert.equal(results.children.length, 0);
  assert.match((nodes.get("recover") as Element).textContent, /上线状态/);
  await recovery.onclick({ preventDefault() {} });
  assert.equal(sort.value, "");
  assert.equal(results.children[0]?.children[0]?.textContent, preview.name);
  assert.ok(results.children[0]?.children.some(child => child.textContent.includes("尚不可调用")));
  query.value = "";

  const vector = { ...units[5], type: "embedding", name: "demo/vector" };
  runInNewContext(script, { ...context, fetch: async () => Response.json({ generated_at: "now", models: [vector, units[5]] }) });
  sort.value = "input";
  await lookup.onsubmit({ preventDefault() {} });
  assert.match(results.children[0]!.children[2]!.textContent, /每百万输入 token 美元价 1$/);
  sort.value = "output";
  await lookup.onsubmit({ preventDefault() {} });
  assert.deepEqual(results.children.map(row => row.children[0]?.textContent), ["demo/5"]);
  sort.value = "";

  const compressed = await readFile("docs/assets/search-v2-summary.json.gz");
  const descriptions = await readFile("docs/assets/search-descriptions.json.gz");
  const { gunzipSync } = await import("node:zlib");
  const original = await readFile("docs/assets/search-summary.json.gz");
  assert.ok(compressed.length < original.length);
  const snapshot = JSON.parse(gunzipSync(original).toString());
  const extra = JSON.parse(gunzipSync(descriptions).toString());
  const inputs = JSON.parse(gunzipSync(await readFile("docs/assets/search-inputs.json.gz")).toString());
  const count = (Math.floor(snapshot.models.length / 100) * 100).toLocaleString("en-US");
  const exact = snapshot.models.length.toLocaleString("en-US");
  for (const file of ["docs/index.html", "docs/zh/index.html"]) {
    const html = await readFile(file, "utf8");
    const date = new Date(snapshot.generated_at).toISOString().replace(".000Z", "Z");
    assert.ok(html.includes(`<time data-catalog-date datetime="${date}">${date.slice(0, 10)}</time>`), file);
    const fields = html.match(/<title>.*?<\/title>|<meta (?:name|property)="(?:og:|twitter:)?description"[^>]*>|<span data-catalog-count>[^<]*|\{"@context":.*?"@type":"SoftwareApplication".*?\}/g);
    assert.equal(fields?.length, 7, file);
    for (const field of fields!) assert.ok(field.includes(exact) && !field.includes(exact + "+"), field);
  }
  for (const file of ["README.md", "README.zh-CN.md",
    "docs/llms.txt", "server.json", "package.json", "skills/sandbase/skill.json"]) {
    assert.ok((await readFile(file, "utf8")).includes(count), file);
  }
  assert.equal(inputs.revision, snapshot.revision);
  const resultCount = inputs.constraints["exa/search"][2].find(([key]: [string]) => key === "numResults");
  assert.equal(typeof resultCount[1].default, "number");
  assert.equal(typeof resultCount[1].example, "number");
  for (const [id, key] of [["youtube/video-transcript", "id"], ["youtube/video-captions", "videoId"],
    ["bilibili/transcript", "url"], ["bilibili/transcript", "cid"], ["douyin/transcript", "url"],
    ["tiktok/video-transcript-full", "url"], ["meshy/rigging", "model_url"], ["1688/search/by-image", "imgUrl"],
    ["channel3-catalog/products-search-by-image", "base64_image"], ["google/lens", "url"]] as const) {
    const [required, fields, others] = inputs.constraints[id];
    const field = fields[required.indexOf(key)] ?? Object.fromEntries(others)[key];
    assert.ok(field.description?.trim(), id);
  }
  assert.equal(inputs.generated_at, snapshot.generated_at);
  const quotaExample = snapshot.models.find((row: { name: string }) => row.name === "app-store/search");
  assert.equal(quotaExample?.price.free_quota, true, "Choose a quota example with a published allowance");
  for (const row of snapshot.models) {
    const [required, fields, others] = inputs.constraints[row.name];
    assert.deepEqual(required, row.required_inputs ?? []);
    for (const [key, field] of others) {
      assert.ok(!required.includes(key) && field && typeof field === "object");
    }
    assert.equal(fields.length, required.length);
    assert.ok(fields.every((field: unknown) => field && typeof field === "object"));
  }
  assert.deepEqual(snapshot.models.find((row: { name: string }) => row.name === "exa/search").required_inputs, ["query"]);
  assert.equal(extra.revision, snapshot.revision);
  assert.equal(extra.generated_at, snapshot.generated_at);
  for (const lang of ["", "zh/"]) {
    const calculator = await readFile("docs/" + lang + "text-cost/index.html", "utf8");
    const prices = JSON.parse(calculator.match(/id="text-prices">(.+?)<\/script>/)![1]!);
    const homePage = await readFile("docs/" + lang + "index.html", "utf8");
    const textRoutes = JSON.parse(homePage.match(/id="text-routes">(.+?)<\/script>/)![1]!);
    assert.deepEqual(textRoutes, Object.keys(prices.models));
    assert.equal(prices.generated_at, snapshot.generated_at);
    for (const row of snapshot.models) {
      const tiers = prices.models[row.name]?.tiers;
      if (tiers) assert.equal(prices.models[row.name].doc,
        row.record.replace("catalog/models/", "docs/models/").replace(/\.json$/, ".md"));
      assert.deepEqual(row.price.text_tiers, tiers?.length > 1 ? tiers : undefined, row.name);
    }
  }
  assert.equal(extra.descriptions.length, snapshot.models.length);
  snapshot.models.forEach((item: { description: string }, i: number) => {
    item.description = extra.descriptions[i];
  });
  const freeRows = snapshot.models.filter((row: { name: string }) => row.name.endsWith(":free"));
  for (const lang of ["", "zh/"]) {
    const html = await readFile("docs/" + lang + "catalog/index.html", "utf8");
    assert.ok(html.includes('data-generated-at="' + snapshot.generated_at + '"'));
    assert.ok(html.includes('data-revision="' + snapshot.revision + '"'));
    const examples = html.split("<!-- snapshot examples -->")[1]?.split("<!-- end examples -->")[0];
    assert.ok(examples?.includes('data-date="' + snapshot.generated_at.slice(0, 10) + '"'));
    for (const tag of ["text-to-image", "image-to-video", "text-to-speech", "web-search", "chat", "speech-to-text", "text-to-video", "image-to-image", "text-to-music", "image-editing"]) {
      assert.ok(examples?.includes('data-tag="' + tag + '"'));
    }
    for (const line of examples!.split("\n").filter(value => value.startsWith("<p data-tag="))) {
      const id = line.match(/<code>([^<]+)<\/code>/)?.[1];
      const row = snapshot.models.find((item: { name: string }) => item.name === id);
      assert.ok(row && !row.name.endsWith(":free"));
      assert.ok(line.includes(`aria-label="${line.includes("用 CLI 查价") ? "用 CLI 查价" : "Inspect with CLI"} · ${id}"`));
      assert.notEqual(row.status, "coming_soon");
      assert.ok(!row.tags.includes("coming-soon"));
      const info = line.match(/data-info="([^"]+)"/)?.[1];
      assert.ok(info);
      assert.deepEqual(JSON.parse(decodeURIComponent(info)), { vendor: row.vendor, price: row.price,
        ...(row.required_inputs ? { required_inputs: row.required_inputs } : {}) });
      const fields = line.match(/data-fields="([^"]+)"/)?.[1];
      if (id === "exa/search") assert.ok(fields);
      if (fields) {
        assert.ok(fields.length <= 1024);
        const inputs = JSON.parse(decodeURIComponent(fields));
        assert.equal(inputs.length, row.required_inputs.length);
        if (id === "exa/search") assert.equal(inputs[0].type, "string");
      }
      assert.ok(line.includes('data-type="' + row.type + '"'));
      assert.ok(line.includes("/blob/main/" + row.record + '"'));
      assert.ok(line.includes("?model=" + encodeURIComponent(row.name) + "#inspect"));
    }
    const llms = html.match(/id="llm-index">(.+?)<\/script>/)?.[1];
    assert.ok(llms);
    assert.deepEqual(JSON.parse(llms), snapshot.models.filter((row: {type: string}) => row.type === "llm")
      .map(({ description, ...item }: Record<string, unknown>) => item));
    const quotas = html.match(/id="quota-index">(.+?)<\/script>/)?.[1];
    assert.ok(quotas);
    assert.deepEqual(JSON.parse(quotas), snapshot.models
      .filter((row: { type: string, status?: string, tags: string[], price: { free_quota?: boolean } }) =>
        row.type === "api" && row.price.free_quota === true && row.status !== "coming_soon" && !row.tags.includes("coming-soon"))
      .map(({ description, ...item }: Record<string, unknown>) => item));
    const quotaPage = await readFile("docs/" + lang + "api-quota/index.html", "utf8");
    const landing = await readFile("docs/" + lang + "index.html", "utf8");
    const routes = JSON.parse(landing.match(/id="api-routes">(.+?)<\/script>/)![1]!);
    for (const row of snapshot.models) {
      assert.equal(routes.namespaces.includes(row.name.split("/")[0]) || routes.ids.includes(row.name),
        row.type === "api", row.name);
    }
    const eligibility = quotaPage.match(/id="quota-eligibility">(.+?)<\/script>/)?.[1];
    assert.ok(eligibility);
    const aliases = snapshot.models.map(({ name }: { name: string }) =>
      "sandbase_" + name.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/_$/, ""));
    const seen = new Set<string>();
    const collisions = new Set<string>();
    for (const alias of aliases) {
      if (seen.has(alias)) collisions.add(alias);
      seen.add(alias);
    }
    assert.deepEqual(JSON.parse(eligibility), {
      ambiguousTools: [...collisions],
      date: snapshot.generated_at.slice(0, 10),
      ids: JSON.parse(quotas).map((row: { name: string }) => row.name),
      vendors: JSON.parse(quotas).map((row: { vendor: string }) => row.vendor)
    });
    const intro = quotaPage.match(/<p id="quota-summary">(.+?)<\/p>/)?.[1];
    assert.ok(intro?.includes(snapshot.generated_at.slice(0, 10)));
    assert.ok(intro?.includes(String(JSON.parse(quotas).length)));
    const descriptions = [...quotaPage.matchAll(/<meta (?:name="(?:twitter:)?description"|property="og:description") content="([^"]+)"/g)];
    assert.equal(descriptions.length, 3);
    for (const match of descriptions) assert.ok(match[1]!.includes(String(JSON.parse(quotas).length)));
    const directory = quotaPage.split("<!-- quota platforms -->")[1]?.split("<!-- end quota platforms -->")[0];
    assert.ok(directory?.includes(snapshot.generated_at.slice(0, 10)));
    const counts = new Map<string, number>();
    for (const { vendor } of JSON.parse(quotas)) counts.set(vendor, (counts.get(vendor) ?? 0) + 1);
    assert.equal(directory!.match(/<a /g)?.length, counts.size);
    for (const [vendor, count] of counts) {
      const href = '../catalog/#filters=q=' + encodeURIComponent(vendor + " free API");
      assert.ok(directory!.split("\n").some(line => line.includes('href="' + href + '"') && line.includes('<span>' + count + '</span>')), vendor);
    }
    const embeddedQuota = new Element();
    embeddedQuota.textContent = quotas;
    nodes.set("quota-index", embeddedQuota);
    const vectors = new Element();
    vectors.textContent = html.match(/id="embedding-index">(.+?)<\/script>/)?.[1] ?? "";
    const vectorIds = snapshot.models.filter((row: { type: string }) => row.type === "embedding")
      .map((row: { name: string }) => row.name);
    assert.deepEqual(JSON.parse(vectors.textContent).map((row: { name: string }) => row.name), vectorIds);
    nodes.set("embedding-index", vectors);
    const embeddedLlm = new Element();
    embeddedLlm.textContent = llms;
    nodes.set("llm-index", embeddedLlm);
    nodes.set("samples", { dataset: { generatedAt: snapshot.generated_at }, querySelectorAll: () => [] });
    runInNewContext(script, context);
    query.value = "video";
    const priorDownload = lookup.onsubmit({ preventDefault() {} });
    assert.equal((nodes.get("submit") as Element & { disabled: boolean }).disabled, true);
    await lookup.onsubmit({ preventDefault() {}, submitter: { value: "free API" } });
    const firstEligible: Element = results.children[0]!;
    assert.ok(firstEligible.children.some(node => node.href?.startsWith("../api-quota/?model=")));
    assert.equal((nodes.get("submit") as Element & { disabled: boolean }).disabled, false);
    await priorDownload;
    assert.equal(results.children[0], firstEligible);
    const beforeSearch = requests.length;
    query.value = "";
    selectedType.value = "embedding";
    await lookup.onsubmit({ preventDefault() {} });
    assert.deepEqual(results.children.map(row => row.children[0]!.textContent), vectorIds.slice(0, 15));
    selectedType.value = "llm";
    await lookup.onsubmit({ preventDefault() {} });
    assert.equal(requests.length, beforeSearch);
    assert.deepEqual(results.children.map(row => row.children[0]!.textContent),
      JSON.parse(llms).slice(0, 15).map((row: { name: string }) => row.name));
    selectedType.value = "";
    for (const term of ["vision models tool calling", "视觉 工具调用"]) {
      query.value = term;
      await lookup.onsubmit({ preventDefault() {} });
      assert.equal(requests.length, beforeSearch);
      const expected: { name: string }[] = JSON.parse(llms).filter((row: { tags: string[] }) =>
        !row.tags.includes("coming-soon") && row.tags.includes("vision") && row.tags.includes("function_calling"));
      assert.deepEqual(results.children.map(row => row.children[0]!.textContent),
        expected.slice(0, 15).map((row: { name: string }) => row.name));
    }
    for (const term of ["free API", "抖音免费接口", "App Store free API", "free API comments", "Douyin free API comments"]) {
      query.value = term;
      await lookup.onsubmit({ preventDefault() {} });
      assert.equal(requests.length, beforeSearch);
      assert.ok(results.children.length > 0, term);
      if (term === "App Store free API") assert.equal(results.children[0]?.children[0]?.textContent, "app-store/search");
    }
    const eligibleRows: { name: string; vendor: string }[] = JSON.parse(quotas);
    for (const vendor of counts.keys()) {
      query.value = 'platform:"' + vendor + '" free API';
      await lookup.onsubmit({ preventDefault() {} });
      assert.equal(requests.length, beforeSearch, vendor);
      const expected = new Set(eligibleRows.filter(row => row.vendor === vendor).map(row => row.name));
      assert.equal(results.children.length, Math.min(15, expected.size), vendor);
      assert.ok(results.children.every(row => expected.has(row.children[0]!.textContent)), vendor);
    }
    query.value = "DeepSeek vision models";
    await lookup.onsubmit({ preventDefault() {} });
    assert.ok(requests.length > beforeSearch);
    runInNewContext(script, context);
    query.value = eligibleRows[0]!.name;
    const loadingApi = lookup.onsubmit({ preventDefault() {} });
    const apiPreview = nodes.get("preview") as Element;
    assert.equal(apiPreview.children[1]!.children.length, 1);
    const apiRow = apiPreview.children[1]!.children[0]!;
    assert.equal(apiRow.children[0]!.textContent, query.value);
    assert.ok(apiRow.children.some(node => node.href?.startsWith("../api-quota/?model=")));
    Object.assign(apiPreview, { querySelector: (selector: string) => selector === "details[open]" ? apiRow : null });
    await loadingApi;
    Reflect.deleteProperty(apiPreview, "querySelector");
    const dismiss = apiPreview.children[2] as Element & { onclick(): void };
    assert.match(dismiss.textContent, /关闭预览/);
    dismiss.onclick();
    assert.equal(apiPreview.children.length, 0);
    assert.equal(focused, nodes.get("notice"));
    nodes.delete("embedding-index");
    nodes.delete("llm-index");
    nodes.delete("quota-index");
    nodes.delete("samples");
    const json = html.match(/id="free-index">(.+?)<\/script>/)?.[1];
    assert.ok(json);
    assert.deepEqual(JSON.parse(json), { scope: "free", generated_at: snapshot.generated_at,
      count: freeRows.length, models: freeRows });
    const embedded = new Element();
    embedded.textContent = json;
    nodes.set("free-index", embedded);
    runInNewContext(script, { ...context, fetch: async () => Response.json({
      generated_at: "now", scope: "free", count: 2, models: items.slice(0, 2)
    }) });
    query.value = "video";
    const pendingVideo = lookup.onsubmit({ preventDefault() {} });
    const freeSearch = lookup.onsubmit({ preventDefault() {}, submitter: { value: "免费聊天" } });
    assert.match((nodes.get("notice") as Element).textContent, /站点快照/);
    assert.equal((nodes.get("submit") as Element & { disabled: boolean }).disabled, false);
    await Promise.all([pendingVideo, freeSearch]);
    query.value = "免费模型";
    await lookup.onsubmit({ preventDefault() {} });
    assert.match((nodes.get("notice") as Element).textContent, /站点快照/);
    assert.equal(results.children.length, Math.min(15, freeRows.length));
    for (const row of results.children) {
      const id = row.children[0]!.textContent;
      const preview = row.children.find(child => child.href?.startsWith("../free-models/#flash"));
      const match = /^deepseek\/deepseek-v4\.1-(flash(?:-1214)?):free$/.exec(id);
      assert.equal(preview?.href, match ? "../free-models/#" + match[1] : undefined);
    }
  }
  // The embedded subset must be usable synchronously, even on a slow network.
  const embeddedFree = new Element();
  embeddedFree.textContent = JSON.stringify({ scope: "free", generated_at: "2026-01-01", count: 1, models: [items[1]] });
  nodes.set("free-index", embeddedFree);
  for (const date of ["2025-01-01", "2026-01-01", "2026-02-01"]) {
    const newer = date === "2026-02-01";
    const data = { scope: "free", generated_at: date, count: 1, models: [{ ...items[1], name: "demo/updated:free" }] };
    runInNewContext(script, { ...context, fetch: async () => Response.json(data) });
    query.value = "免费模型";
    results.replaceChildren();
    const loading = lookup.onsubmit({ preventDefault() {} });
    const first: Element | undefined = results.children[0];
    assert.equal(first?.children[0]?.textContent, "demo/chat:free");
    await loading;
    assert.equal(results.children[0]?.children[0]?.textContent, newer ? "demo/updated:free" : "demo/chat:free");
    if (!newer) assert.equal(results.children[0], first);
  }
  // A second search can leave the free subset before the first fetch resolves.
  runInNewContext(script, context);
  query.value = "免费模型";
  const initial = lookup.onsubmit({ preventDefault() {} });
  query.value = "demo/chat:free-preview";
  await lookup.onsubmit({ preventDefault() {} });
  await initial;
  assert.equal(results.children[0]?.children[0]?.textContent, "demo/chat:free-preview");
  const malformed = (models: unknown[]) => Response.json({
    generated_at: snapshot.generated_at, count: models.length, models
  });
  for (const failure of [
    malformed([items[0], { ...items[0], display_name: "Duplicate ID" }]),
    malformed([{ ...items[0], name: " " }]),
    new Response(null, { status: 503 }), Response.json({ models: [] }), new Response("{")
  ]) {
    const downloads: string[] = [];
    runInNewContext(script, {
      ...context, Uint8Array, Response, Blob, DecompressionStream,
      fetch: async (url: string) => {
        downloads.push(url);
        if (downloads.length === 1) return failure;
        if (downloads.length === 2) return new Response(new Uint8Array(compressed));
        return new Response(new Uint8Array(descriptions));
      }
    });
    query.value = "exa/search";
    await lookup.onsubmit({ preventDefault() {} });
    assert.equal(downloads[1], "../../assets/search-v2-summary.json.gz");
    assert.equal(downloads[2], "../../assets/search-descriptions.json.gz");
    assert.doesNotMatch((nodes.get("notice") as Element).textContent, /正在加载描述/);
    assert.equal(results.children[0]?.children[0]?.textContent, "exa/search");
    assert.match((nodes.get("notice") as Element).textContent, /站点快照 \d{4}-\d\d-\d\d \d\d:\d\d UTC/);
  }

  nodes.set("samples", { dataset: {}, querySelectorAll: () => [] });
  for (const status of [503, 404]) {
    const paths: string[] = [];
    let attempts = 0;
    let firstVisible;
    const selectors = new Map<string, Element[]>();
    results.replaceChildren();
    runInNewContext(script, {
      ...context, Uint8Array, Response, Blob, DecompressionStream,
      document: { ...context.document, querySelectorAll: (key: string) => selectors.get(key) ?? [] },
      fetch: async (url: string) => {
        if (url.endsWith("index.json")) throw new Error("offline");
        paths.push(url.split("/").at(-1)!);
        if (url.endsWith("summary.json.gz")) {
          if (++attempts === 1) return new Response(null, { status });
          return new Response(new Uint8Array(compressed));
        }
        firstVisible = results.children[0]?.children[0]?.textContent;
        return new Response(new Uint8Array(descriptions));
      }
    });
    query.value = "sandbase inspect exa/search";
    const lookupPending = lookup.onsubmit({ preventDefault() {} });
    const preview = nodes.get("preview") as Element;
    assert.match(preview.children[0]!.textContent, /尚未核实.*exa\/search/);
    const commands = preview.children[1]!.children;
    assert.equal(commands[2]!.textContent, "python3 examples/python/import_catalog.py --show exa/search --json");
    assert.equal(commands[3]!.textContent, "复制 Python 命令");
    assert.equal(commands[1]!.children[0]!.href, "https://github.com/sandbaseai/sandbase/archive/refs/heads/main.zip");
    assert.equal(commands[5]!.textContent, "sandbase inspect exa/search");
    assert.equal(commands[6]!.textContent, "复制 CLI 命令");
    const toggle = commands[4]!.children[0]!.children[0]! as Element & { checked: boolean; onchange(): void };
    selectors.set(".inspect-choice input", [toggle]);
    selectors.set("code.inspect-command", [Object.assign(commands[5]!, { nextElementSibling: commands[6] })]);
    for (const enabled of [true, false]) {
      toggle.checked = enabled;
      toggle.onchange();
      const prefix = enabled ? "npx -y @sandbaseai/cli@latest" : "sandbase";
      assert.equal(commands[5]!.textContent, prefix + " inspect exa/search");
      assert.equal(commands[2]!.textContent, "python3 examples/python/import_catalog.py --show exa/search --json");
    }
    await lookupPending;
    if (status === 503) assert.equal(firstVisible, "exa/search");
    assert.deepEqual(paths, status === 503
      ? ["search-v2-summary.json.gz", "search-v2-summary.json.gz", "search-descriptions.json.gz"]
      : ["search-v2-summary.json.gz"]);
  }

  // A stalled first byte should not block a usable copy of the same catalog.
  const previousSamples = nodes.get("samples")!;
  nodes.set("samples", { dataset: { generatedAt: snapshot.generated_at, revision: snapshot.revision }, querySelectorAll: () => [] });
  for (const mode of ["stalled", "active", "saveData", "stale"]) {
    const paths: string[] = [];
    let started!: () => void;
    const received = new Promise<void>(resolve => { started = resolve; });
    let finish!: () => void;
    let stalled!: AbortSignal;
    let deadline: (() => void) | undefined;
    runInNewContext(script, {
      ...context, Uint8Array, Response, Blob, TransformStream, DecompressionStream,
      navigator: { connection: { saveData: mode === "saveData" } },
      setTimeout: (fn: () => void, ms: number) => {
        if (ms !== 5000) return setTimeout(fn, ms);
        deadline = fn;
        return fn;
      },
      clearTimeout: (handle: ReturnType<typeof setTimeout> | (() => void)) => {
        if (typeof handle === "function") deadline = undefined;
        else clearTimeout(handle);
      },
      fetch: async (url: string, { signal }: { signal: AbortSignal }) => {
        if (url.endsWith(".json")) throw new Error("offline");
        paths.push(url.split("/").at(-1)!);
        if (url.endsWith("search-v2-summary.json.gz")) {
          stalled = signal;
          return new Response(new ReadableStream<Uint8Array>({
            start(controller) {
              started();
              const split = mode === "active" ? 10 : 0;
              if (split) controller.enqueue(compressed.slice(0, split));
              finish = () => { controller.enqueue(compressed.slice(split)); controller.close(); };
              signal.addEventListener("abort", () => controller.error(signal.reason));
            }
          }));
        }
        if (url.endsWith("search-summary.json.gz")) {
          if (mode === "stale") return Response.json({ ...snapshot, revision: "old" });
          return new Response(new Uint8Array(original));
        }
        return new Response(new Uint8Array(descriptions));
      }
    });
    query.value = "exa/search";
    const pendingLookup = lookup.onsubmit({ preventDefault() {} });
    await received;
    await new Promise(resolve => setImmediate(resolve));
    if (mode === "active" || mode === "saveData") {
      assert.equal(deadline, undefined);
      finish();
    } else {
      assert.ok(deadline);
      deadline();
      if (mode === "stale") finish();
    }
    await pendingLookup;
    assert.equal(stalled.aborted, mode === "stalled", mode);
    assert.equal(paths.includes("search-summary.json.gz"), mode === "stalled" || mode === "stale");
    assert.equal(results.children[0]?.children[0]?.textContent, "exa/search");
  }

  nodes.set("samples", previousSamples);

  // A description-only match moves the last visible result beyond page one.
  const moving = Array.from({ length: 16 }, (_, i) => ({
    name: i ? "demo/clip-" + i : "demo/first", vendor: "Demo", tags: [], type: "video"
  }));
  const revision = { revision: "moving", generated_at: snapshot.generated_at };
  let anchored = false;
  let reading: Element | undefined;
  runInNewContext(script, {
    ...context, Uint8Array, Response, Blob, DecompressionStream,
    window: { innerHeight: 800 },
    requestAnimationFrame: () => { anchored = true; },
    fetch: async (url: string) => {
      if (url.endsWith("summary.json.gz")) return Response.json({ ...revision, models: moving, count: moving.length });
      if (!url.endsWith("descriptions.json.gz")) throw new Error("offline");
      reading = results.children[14];
      results.children.forEach((child, i) => Object.assign(child, {
        getBoundingClientRect: () => ({ top: (i - 14) * 100, bottom: (i - 13) * 100 })
      }));
      return Response.json({ ...revision, descriptions: moving.map(() => "clip") });
    }
  });
  query.value = "clip";
  await lookup.onsubmit({ preventDefault() {} });
  assert.equal(results.children[15]?.children[0]?.textContent, "demo/clip-15");
  assert.equal(anchored, true);
  assert.equal(results.children[15], reading, "keep the original panel and its controls");

  // Recover a failed description transfer without fetching the summary twice.
  for (const status of [503, 404]) {
    const paths: string[] = [];
    const modes: string[] = [];
    runInNewContext(script, {
      ...context, Uint8Array, Response, Blob, DecompressionStream,
      fetch: async (url: string, options: { cache: string }) => {
        if (url.endsWith("index.json")) throw new Error("offline");
        paths.push(url.split("/").at(-1)!);
        if (url.endsWith("summary.json.gz")) return new Response(new Uint8Array(compressed));
        modes.push(options.cache);
        return modes.length === 1 ? new Response(null, { status }) : new Response(new Uint8Array(descriptions));
      }
    });
    query.value = "exa/search";
    await lookup.onsubmit({ preventDefault() {} });
    assert.deepEqual(modes, status === 503 ? ["default", "no-cache"] : ["default"]);
    assert.deepEqual(paths, ["search-v2-summary.json.gz", ...modes.map(() => "search-descriptions.json.gz")]);
    assert.equal(results.children[0]?.children[0]?.textContent, "exa/search");
    assert.equal((nodes.get("notice") as Element).textContent.includes("描述未加载"), status === 404);
  }

  // The summary renders before descriptions start. A mismatched revision
  // must leave the already visible summary intact.
  let partialNotice = "";
  let sendRows!: (r: Response) => void;
  let sendDescriptions!: (r: Response) => void;
  const waitingRows = new Promise<Response>(resolve => { sendRows = resolve; });
  const waitingDescriptions = new Promise<Response>(resolve => { sendDescriptions = resolve; });
  const assetRequests: string[] = [];
  const retryContext = {
    ...context, Uint8Array, Response, Blob, DecompressionStream,
    fetch: async (url: string) => {
      if (url.endsWith("index.json")) throw new Error("offline");
      if (url.endsWith("descriptions.json.gz")) {
        assert.equal(results.children[0]?.children[0]?.textContent, "exa/search");
      }
      assetRequests.push(url);
      return url.endsWith("summary.json.gz") ? waitingRows : waitingDescriptions;
    }
  };
  const embeddedModels = new Element();
  embeddedModels.textContent = JSON.stringify(items.slice(0, 2));
  nodes.set("llm-index", embeddedModels);
  runInNewContext(script, retryContext);
  results.replaceChildren();
  query.value = "聊天 Demo";
  const searching = lookup.onsubmit({ preventDefault() {} });
  const initialPreview = (nodes.get("preview") as Element).children[1]!.children;
  assert.deepEqual(initialPreview.map(row => row.children[0]!.textContent), items.slice(0, 2).map(item => item.name));
  query.value = "sandbase_exa_search";
  await lookup.onsubmit({ preventDefault() {} });
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(assetRequests, ["../../assets/search-v2-summary.json.gz"]);
  sendRows(new Response(new Uint8Array(compressed)));
  const deadline = Date.now() + 3000;
  while (!(nodes.get("notice") as Element).textContent.includes("正在加载描述") && Date.now() < deadline) {
    await new Promise(resolve => setTimeout(resolve, 10));
  }
  assert.match((nodes.get("notice") as Element).textContent, /正在加载描述/);
  assert.deepEqual(assetRequests, ["../../assets/search-v2-summary.json.gz", "../../assets/search-descriptions.json.gz"]);
  const visibleRow = results.children[0];
  assert.ok(visibleRow);
  sendDescriptions(Response.json({ ...extra, revision: "different" }));
  await searching;
  assert.equal(results.children[0], visibleRow);
  assert.match((nodes.get("notice") as Element).textContent, /描述未加载/);
  assert.equal(results.children[0]?.children[0]?.textContent, "exa/search");

  // Retry the missing part in place, even without Cache Storage.
  assetRequests.length = 0;
  const retry = nodes.get("refresh") as { onclick(event: { preventDefault(): void }): Promise<void> };
  const restored = new Response(new Uint8Array(descriptions));
  const retryFetch = async (url: string) => { assetRequests.push(url); return restored; };
  // Replace the global fetch used by the existing page without reloading it.
  Object.assign(retryContext, { fetch: retryFetch });
  await retry.onclick({ preventDefault() {} });
  assert.equal(results.children[0], visibleRow);
  assert.deepEqual(assetRequests, ["../../assets/search-descriptions.json.gz"]);
  assert.doesNotMatch((nodes.get("notice") as Element).textContent, /描述未加载/);

  assert.doesNotMatch((nodes.get("notice") as Element).textContent, /正在加载描述/);
  assert.equal((nodes.get("refresh") as { hidden: boolean }).hidden, false);
  assert.equal((nodes.get("refresh") as Element).textContent, "刷新");

  for (const mode of ["same", "changed", "probe-error", "asset-error", "mixed-deployment", "api-free"]) {
    const paths: string[] = [];
    const dataset = { generatedAt: snapshot.generated_at, revision: mode === "mixed-deployment" ? "other" : snapshot.revision };
    nodes.set("samples", { dataset, querySelectorAll: () => [] });
    runInNewContext(script, {
      ...context, Uint8Array, Response, Blob, DecompressionStream,
      fetch: async (url: string) => {
        paths.push(url.split("/").at(-1)!);
        if (url.endsWith("free.json")) {
          if (mode === "probe-error") throw new Error("unavailable");
          return Response.json({ scope: "free", models: [], count: 0,
            generated_at: mode === "changed" ? "later" : snapshot.generated_at });
        }
        if (url.endsWith("index.json")) return Response.json({ generated_at: "live", models: items });
        if (mode === "asset-error") throw new Error("unavailable");
        return new Response(new Uint8Array(url.endsWith("summary.json.gz") ? compressed : descriptions));
      }
    });
    // A cold API search needs the API index even when :free is checked.
    selectedType.value = mode === "api-free" ? "api" : "";
    freeFilter.checked = mode === "api-free";
    query.value = "exa/search";
    await lookup.onsubmit({ preventDefault() {} });
    if (mode === "api-free") {
      assert.ok(paths.includes("search-v2-summary.json.gz"));
      freeFilter.checked = false;
      selectedType.value = "";
      continue;
    }
    assert.equal(paths[0], "free.json");
    assert.equal(paths.includes("index.json"), mode !== "same", mode);
    assert.equal(results.children[0]?.children[0]?.textContent, "exa/search");
    if (mode === "same") {
      assert.deepEqual(paths, ["free.json", "search-v2-summary.json.gz", "search-descriptions.json.gz"]);
      paths.length = 0;
      await retry.onclick({ preventDefault() {} });
      assert.deepEqual(paths, ["index.json"]);
    }
  }

  const parts = new Map<string, Response>();
  const sampleData = { revision: snapshot.revision };
  nodes.set("samples", { dataset: sampleData, querySelectorAll: () => [] });
  const downloads: string[] = [];
  let interrupted = true;
  const resumePage = async () => {
    downloads.length = 0;
    runInNewContext(script, {
      ...context, Uint8Array, Response, Blob, DecompressionStream,
      caches: { open: async () => ({
        match: async (key: string) => parts.get(key)?.clone(),
        put: async (key: string, value: Response) => { parts.set(key, value); }
      }) },
      fetch: async (url: string) => {
        downloads.push(url);
        if (url.endsWith("summary.json.gz")) return new Response(new Uint8Array(compressed));
        if (!interrupted && url.endsWith("descriptions.json.gz")) {
          partialNotice = (nodes.get("notice") as Element).textContent;
          return new Response(new Uint8Array(descriptions));
        }
        throw new Error("offline");
      }
    });
    await lookup.onsubmit({ preventDefault() {} });
  };
  await resumePage();
  assert.equal(parts.size, 1);
  const cachedSummary = await [...parts.values()][0]!.clone().json();
  assert.deepEqual(cachedSummary.data, JSON.parse(gunzipSync(original).toString()));
  assert.match((nodes.get("notice") as Element).textContent, /描述未加载/);
  sampleData.revision = "new-deployment";
  await resumePage();
  assert.ok(downloads.some(url => url.endsWith("summary.json.gz")));
  sampleData.revision = snapshot.revision;
  interrupted = false;
  await resumePage();
  assert.deepEqual(downloads, ["../../assets/search-descriptions.json.gz"]);
  assert.match(partialNotice, /浏览器缓存/);
  await resumePage();
  assert.equal(downloads.length, 0);

  // A fresh deployment must supersede an otherwise unexpired full cache.
  const older = new Date(Date.parse(snapshot.generated_at) - 3600000).toISOString();
  const newer = new Date(Date.parse(snapshot.generated_at) + 3600000).toISOString();
  nodes.set("samples", { dataset: { revision: snapshot.revision, generatedAt: snapshot.generated_at }, querySelectorAll: () => [] });
  for (const mode of ["older", "offline", "newer", "same", "revision", "lagging"]) {
    const stamp = mode === "newer" ? newer : mode === "same" || mode === "revision" ? snapshot.generated_at : older;
    const data = { generated_at: stamp, revision: mode === "revision" ? "previous" : snapshot.revision,
      models: [{ ...items[0], name: "demo/cached" }] };
    const paths: string[] = [];
    runInNewContext(script, {
      ...context, Uint8Array, Response, Blob, DecompressionStream,
      caches: { open: async () => ({
        match: async () => Response.json({ saved: Date.now(), backup: mode === "revision", data }),
        put: async () => {}
      }) },
      fetch: async (url: string) => {
        paths.push(url);
        if (mode === "offline") throw new Error("offline");
        if (mode === "lagging" && url.endsWith("index.json")) return Response.json(data);
        if (url.endsWith("free.json")) return Response.json({ scope: "free",
          generated_at: mode === "lagging" ? older : snapshot.generated_at, count: 0, models: [] });
        return new Response(new Uint8Array(url.endsWith("summary.json.gz") ? compressed : descriptions));
      }
    });
    const update = mode === "older" || mode === "revision" || mode === "lagging";
    query.value = update ? "exa/search" : "demo/cached";
    await lookup.onsubmit({ preventDefault() {} });
    assert.equal(results.children[0]?.children[0]?.textContent, query.value, mode);
    assert.equal(paths.length > 0, update || mode === "offline", mode);
  }
  nodes.set("samples", { dataset: sampleData, querySelectorAll: () => [] });

  const saved: { key?: string, value?: string } = {};
  const store = {
    async match() { return saved.value ? new Response(saved.value) : undefined; },
    async put(key: string, response: Response) {
      saved.key = key;
      saved.value = await response.text();
    }
  };
  const persistent = { ...context, Response, caches: { open: async () => store } };
  const startPage = async () => {
    runInNewContext(script, persistent);
    await lookup.onsubmit({ preventDefault() {} });
    await new Promise(resolve => setImmediate(resolve));
  };
  query.value = "private-query";
  await startPage();
  assert.equal(saved.key, "https://raw.githubusercontent.com/sandbaseai/sandbase/main/catalog/index.json");
  assert.ok(saved.value && !saved.value.includes(query.value));
  const firstCount = requests.length;
  query.value = "exa/search";
  await startPage();
  assert.equal(requests.length, firstCount);
  assert.match((nodes.get("notice") as Element).textContent, /浏览器缓存/);
  const refresh = nodes.get("refresh") as { onclick(event: { preventDefault(): void }): Promise<void> };
  await refresh.onclick({ preventDefault() {} });
  assert.equal(requests.length, firstCount + 1);
  assert.doesNotMatch((nodes.get("notice") as Element).textContent, /浏览器缓存/);
  await new Promise(resolve => setImmediate(resolve));
  const entry = JSON.parse(saved.value);
  for (const invalid of ["{", JSON.stringify({ ...entry, data: { models: [] } }),
    JSON.stringify({ ...entry, data: { ...entry.data, count: 2, models: [items[0], items[0]] } }),
    JSON.stringify({ ...entry, saved: Date.now() - 720 * 60000 }),
    JSON.stringify({ ...entry, backup: true, saved: Date.now() - 30 * 60000 })]) {
    saved.value = invalid;
    const before = requests.length;
    await startPage();
    assert.equal(requests.length, before + 1);
    assert.equal(results.children[0]?.children[0]?.textContent, "exa/search");
  }

  for (const [term, saveData, delay] of [["exa/search", false, 0], ["web search", false, 0],
    ["exa/search", true, 1200], ["web search", true, 1200]] as const) {
    const delays: number[] = [];
    runInNewContext(script, {
      ...context, navigator: { connection: { saveData } },
      setTimeout: (callback: () => void, ms: number) => {
        delays.push(ms);
        return setTimeout(callback, ms);
      }
    });
    query.value = term;
    const before = requests.length;
    await lookup.onsubmit({ preventDefault() {} });
    assert.ok(delays.includes(delay));
    assert.equal(requests.length, before + 1, "fast upstream avoids a second download");
    delays.length = 0;
    await refresh.onclick({ preventDefault() {} });
    assert.ok(delays.includes(1200));
  }

  // An arriving chunk replaces the inactivity deadline. Stop must abort the
  // transfer and allow the user to retry without stale UI updates.
  const idle = new Set<() => void>();
  let stream!: ReadableStreamDefaultController<Uint8Array>;
  let active!: AbortSignal;
  runInNewContext(script, {
    ...context, TransformStream, Response,
    setTimeout: (fn: () => void, ms: number) => {
      const handle = () => fn();
      if (ms === 25000) idle.add(handle);
      return handle;
    },
    clearTimeout: (fn: () => void) => idle.delete(fn),
    fetch: async (_url: string, options: {signal: AbortSignal}) => {
      active = options.signal;
      return new Response(new ReadableStream<Uint8Array>({
        start(controller) {
          stream = controller;
          active.addEventListener("abort", () => controller.error(active.reason));
        }
      }));
    }
  });
  const loadingIndex = lookup.onsubmit({ preventDefault() {} });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(idle.size, 1);
  const [firstDeadline] = idle;
  stream.enqueue(new TextEncoder().encode('{"models":'));
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(idle.size, 1);
  assert.ok(!idle.has(firstDeadline!));
  const stop = nodes.get("cancel-download") as { hidden: boolean; onclick(): void };
  stop.onclick();
  await loadingIndex;
  assert.ok(active.aborted && stop.hidden);
  assert.equal((nodes.get("refresh") as Element & { hidden: boolean }).hidden, false);
  assert.equal((nodes.get("refresh") as Element).textContent, "重新搜索");
  assert.equal(focused, nodes.get("refresh"));
  assert.equal(idle.size, 0);
  assert.match((nodes.get("notice") as Element).textContent, /已停止下载/);
  query.value = "vision models";
  lookup.oninput({ target: query });
  assert.equal((nodes.get("refresh") as Element & { hidden: boolean }).hidden, true);
  assert.match((nodes.get("notice") as Element).textContent, /搜索条件已更改/);

  const collisions = ["demo/a-b", "demo/a_b"].map(name => ({ ...items[0], name }));
  runInNewContext(script, { ...context, fetch: async () => ({ ok: true, json: async () => ({
    generated_at: "test", models: collisions
  }) }) });
  query.value = "sandbase_demo_a_b";
  selectedType.value = "video";
  await lookup.onsubmit({ preventDefault() {} });
  assert.equal(results.children.length, 0);
  assert.equal(recovery.hidden, false);
  assert.equal(selectedType.value, "video");
  await recovery.onclick({ preventDefault() {} });
  assert.equal(query.value, "sandbase_demo_a_b");
  assert.equal(selectedType.value, "");
  assert.equal(results.children.length, 2);
  for (const result of results.children) {
    assert.ok(!result.children.at(-1)!.children.some(child => child.textContent === "sandbase_demo_a_b"));
  }

  let resolveRemote!: (value: unknown) => void;
  const remote = new Promise(resolve => { resolveRemote = resolve; });
  const file = { files: [{ text: async () => JSON.stringify({
    generated_at: "local", models: [{ ...items[0], name: "local/model" }]
  }) }], disabled: false, onchange: async () => {} };
  nodes.set("file", file);
  const exitLocal = { hidden: true, onclick() {} };
  nodes.set("exit-local", exitLocal);
  Object.assign(lookup, { reset() { query.value = ""; } });
  Object.assign(query, { focus() {} });
  runInNewContext(script, { ...context, window: { addEventListener() {} }, location: { hash: "" }, fetch: async () => ({ ok: true, json: () => remote }) });
  query.value = "exa/search";
  selectedType.value = "api";
  const validFiles = file.files;
  for (const [name, data, reason] of [["archive.zip", {}, "解压"], ["free.json", { scope: "free" }, "免费模型子集"],
    ["search.json", { name: "exa/search" }, "单个模型"]] as const) {
    let read = false;
    const wrong = { name, text: async () => { read = true; return JSON.stringify(data); } };
    file.files = [wrong];
    await file.onchange();
    const message = (nodes.get("notice") as Element).textContent;
    assert.ok(message.includes(reason) && message.includes("catalog/index.json"));
    assert.equal(read, name !== "archive.zip");
    assert.equal(query.value, "exa/search");
  }
  file.files = [{ text: async () => JSON.stringify({ generated_at: "local", models: [items[0], items[0]] }) }];
  await file.onchange();
  assert.match((nodes.get("notice") as Element).textContent, /重复或空白 ID/);
  assert.equal(results.children.length, 0);
  assert.equal(query.value, "exa/search");
  assert.equal(selectedType.value, "api");
  query.value = selectedType.value = "";
  file.files = validFiles;
  const waiting = lookup.onsubmit({ preventDefault() {} });
  assert.equal(file.disabled, false);
  await file.onchange();
  resolveRemote({ generated_at: "remote", models: items });
  await waiting;
  assert.equal(results.children[0]?.children[0]?.textContent, "local/model");
  assert.match((nodes.get("notice") as Element).textContent, /本地文件 local/);
  const localRow = results.children[0]!;
  assert.ok(localRow.children.some(child => child.textContent === items[0]!.record));
  function checkLocalLinks(node: Element) {
    assert.notEqual(node.textContent, "sandbase_local_model");
    if (node.href) assert.equal(node.href, "https://github.com/sandbaseai/sandbase/archive/refs/heads/main.zip");
    for (const child of node.children ?? []) checkLocalLinks(child);
  }
  checkLocalLinks(localRow);
  assert.equal(exitLocal.hidden, false);
  query.value = "private";
  exitLocal.onclick();
  assert.equal(query.value, "");
  assert.equal(exitLocal.hidden, true);
  assert.equal(results.children.length, 0);

  const languageOnly = { href: "" };
  runInNewContext(script, { ...context, location: new URL("https://sandbaseai.github.io/cli/catalog/?lang=go"),
    window: { addEventListener() {} }, document: { ...context.document, querySelectorAll: () => [],
      getElementById: (id: string) => id === "language" ? languageOnly : context.document.getElementById(id) } });
  assert.ok(languageOnly.href.endsWith("/catalog/?lang=go"));
  const location = new URL("https://sandbaseai.github.io/cli/catalog/?client=codex&shell=cmd&python=py&lang=go&model=other/id&extra=private");
  const links = ["../?model=exa%2Fsearch#inspect", "../api-quota/", "../sdk-offline/#examples", "../#connect"]
    .map(path => new URL(path, location));
  runInNewContext(script, { ...context, location, window: { addEventListener() {} },
    document: { ...context.document, querySelectorAll: (key: string) =>
      key === 'a[href^="../"]:not([lang])' ? links : [] } });
  for (const link of links) {
    assert.equal(link.searchParams.get("client"), "codex");
    assert.equal(link.searchParams.get("shell"), "cmd");
    assert.equal(link.searchParams.get("python"), "py");
    assert.equal(link.searchParams.has("extra"), false);
    assert.equal(link.searchParams.get("model"), link.hash === "#inspect" ? "exa/search" : null);
    assert.equal(link.searchParams.get("lang"), "go");
  }
  assert.deepEqual(links.map(link => link.hash), ["#inspect", "", "#examples", "#connect"]);
});

test("catalog shares only explicit filters and restores validated fragments", async () => {
  const { readFile } = await import("node:fs/promises");
  const { runInNewContext } = await import("node:vm");
  const script = await readFile("docs/assets/catalog.js", "utf8");
  const location = new URL("https://sandbaseai.github.io/cli/catalog/?private=ignored&shell=cmd&client=cursor");
  const alternate = "../zh/catalog/?shell=cmd&client=cursor";
  let submissions = 0;
  let restore = () => {};
  const sharing = { open: false, hidden: true, ontoggle: () => {} };
  const warning = { hidden: true, focus() {} };
  const language = { href: "../zh/catalog/" };
  let editing = false;
  let edit = (_event: object) => {};
  const query = { value: "网页搜索 + exa", focus() { editing = true; }, scrollIntoView() {} };
  const type = { value: "api", options: [{value: ""}, {value: "api"}] };
  const free = { checked: false };
  const sort = { value: "call" };
  class ShareNode {
    textContent = "";
    href = "";
    children: ShareNode[] = [];
    append(...items: ShareNode[]) { this.children.push(...items); }
  }
  const links: ShareNode[] = [];
  const row = { querySelector: () => ({ open: true }), getBoundingClientRect: () => ({ top: 25 }) };
  let followResult = () => {};
  const nodes: Record<string, object> = {
    "platform-choices": { replaceChildren() {} },
    results: { children: [row], addEventListener(event: string, fn: (event: object) => void) {
      if (event === "click") followResult = () => fn({ target: { closest: () => row } });
    } },
    "filter-error": warning, language, sharing, query, type, free, "price-sort": sort, lookup: {requestSubmit: () => submissions++},
    "share-output": { replaceChildren: () => links.splice(0), append: (...items: typeof links) => links.push(...items) }
  };
  let pageshow = () => {};
  const history = {
    state: { catalogPosition: { row: 4, top: 50, shown: 15, sharedLimit: "" } } as Record<string, unknown>,
    replaceState(state: Record<string, unknown>, _: string, path?: string) {
      this.state = state;
      if (path) location.href = new URL(path, location).href;
    }
  };
  runInNewContext(script, { clearTimeout, location, URL, URLSearchParams, history,
    performance: { getEntriesByType: () => [{ type: "back_forward" }] },
    setTimeout: (fn: () => void) => fn(),
    window: { addEventListener: (name: string, fn: (event?: object) => void) => {
      if (name === "hashchange") restore = fn;
      if (name === "pageshow") pageshow = () => fn({ persisted: false });
    } },
    document: { documentElement: {lang: "en"},
      querySelectorAll: (selector: string) => selector === 'a[href="#query"]'
        ? [{ id: "edit", addEventListener(_name: string, fn: typeof edit) { edit = fn; } }] : [],
      createElement: () => new ShareNode(), getElementById: (id: string) => nodes[id] ??= {} }
  });
  assert.equal(submissions, 0);
  assert.equal(links.length, 0);
  sharing.open = true;
  sharing.ontoggle();
  const shared = new URL(links[0]!.textContent);
  assert.equal(shared.search, "");
  assert.ok(shared.hash.endsWith("&sort=call"));
  sort.value = "";
  assert.equal(links[6]!.textContent, 'python3 examples/python/import_catalog.py --search "' + shared.href + '"');
  assert.ok(links[8]!.href.endsWith("/offline-catalog.md"));
  assert.equal(links[4]!.children[0]!.href, "https://github.com/sandbaseai/sandbase/archive/refs/heads/main.zip");
  const format = links[5]!.children[0]! as ShareNode & { checked: boolean; onchange(): void };
  format.checked = true;
  format.onchange();
  assert.ok(links[6]!.textContent.endsWith('" --json'));
  format.checked = false;
  format.onchange();
  assert.ok(links[6]!.textContent.endsWith('"'));
  for (const input of ["Bearer PRIVATE_TEST", "SANDBASE_API_KEY=private", "sk-private-test", "sb_private_test", "Cookie: sid=private",
    "https://example.org/?token=test", "[exa/search](https://example.org/path)", "sandbase inspect exa/search --key test",
    'curl -H "Authorization: Bearer test"', '{"api_key":"test"}']) {
    query.value = input;
    sharing.ontoggle();
    assert.equal(links.length, 0, input);
  }
  for (const [input, expected] of [["模型 ID：**demo／chat：free**。", "demo/chat:free"],
    ["“exa/\u200bsearch”", "exa/search"], ["**exa/search", "**exa/search"], ["exa/search.", "exa/search."]] as const) {
    query.value = input;
    sharing.ontoggle();
    const filters = new URLSearchParams(new URL(links[0]!.textContent).hash.slice("#filters=".length));
    assert.equal(filters.get("q"), expected);
    assert.equal(filters.get("type"), "api");
  }
  query.value = 'quote " & $() ' + String.fromCharCode(96);
  sharing.ontoggle();
  assert.match(links[6]!.textContent, /q=quote\+%22\+%26\+%24%28%29\+%60&type=api"$/);
  assert.ok(!links[6]!.textContent.includes("private"));
  assert.equal(new URL(links[3]!.href, location).pathname, "/cli/zh/catalog/");
  location.hash = shared.hash;
  query.value = type.value = "";
  restore();
  assert.equal(language.href, alternate + shared.hash);
  sharing.ontoggle();
  assert.equal(language.href, alternate + shared.hash);
  assert.equal(query.value, "网页搜索 + exa");
  assert.equal(type.value, "api");
  assert.equal(sort.value, "call");
  assert.equal(submissions, 1);
  for (const invalid of ["q=Bearer+PRIVATE_TEST", "q=https%3A%2F%2Fexample.org", "q=%E7%BD", "q=abc%2", "q=abc&", "q=a&limit=0", "q=a&limit=101", "q=a&limit=1&limit=2", "q=a&limit=1.2", "limit=3", "q=a&q=b", "sort=cheap", "sort=call&sort=input", "type=bad", "free=no", "q=" + "x".repeat(257), "file=data"]) {
    location.hash = "#filters=" + invalid;
    restore();
    assert.equal(language.href, alternate);
    assert.equal(warning.hidden, false);
    assert.equal(query.value, "网页搜索 + exa");
    assert.equal(type.value, "api");
  }
  assert.equal(submissions, 1);
  location.hash = "#filters=q=exa&type=api&limit=3";
  restore();
  assert.equal(warning.hidden, true);
  let prevented = false;
  edit({ preventDefault() { prevented = true; } });
  assert.ok(prevented && editing);
  let focusedType = false;
  Object.assign(type, { focus() { focusedType = true; }, scrollIntoView() {} });
  const filters = { open: false };
  nodes.filters = filters;
  query.value = "";
  editing = prevented = false;
  edit({ preventDefault() { prevented = true; } });
  assert.ok(prevented && filters.open && focusedType && !editing);
  query.value = "exa";
  assert.equal(location.hash, "#filters=q=exa&type=api&limit=3");
  assert.equal(language.href, alternate + "#filters=q=exa&type=api&limit=3");
  assert.ok(links[0]!.textContent.endsWith("type=api&limit=3"));
  assert.ok(links[6]!.textContent.includes("type=api&limit=3"));
  location.hash = "#filters=free=1";
  restore();
  assert.equal(language.href, alternate + "#filters=free=1");
  const focused: string[] = [];
  Object.assign(free, { focus() { focused.push("free"); }, scrollIntoView() {} });
  Object.assign(sort, { focus() { focused.push("sort"); }, scrollIntoView() {} });
  edit({ preventDefault() {} });
  free.checked = false;
  sort.value = "call";
  edit({ preventDefault() {} });
  assert.deepEqual(focused, ["free", "sort"]);
  sort.value = "";
  free.checked = true;
  let cleared = false;
  Object.assign(nodes.lookup!, {reset() { query.value = type.value = sort.value = ""; free.checked = false; }});
  Object.assign(nodes.results!, {replaceChildren() { cleared = true; }});
  nodes.preview = {replaceChildren() {}};
  location.hash = "";
  restore();
  assert.equal(cleared, true);
  assert.equal(free.checked, false);
  assert.equal(language.href, alternate);
  assert.equal(links.length, 0);
  location.hash = "#sdk";
  restore();
  assert.equal(language.href, alternate + "#sdk");
  location.hash = "#sdk-private";
  restore();
  assert.equal(language.href, alternate);
  location.hash = "#filters=free=1";
  restore();
  assert.equal(free.checked, true);
  nodes.file = { files: [{}] };
  restore();
  assert.equal(language.href, alternate);
  assert.equal(free.checked, true);
  assert.equal(sort.value, "");
  assert.equal(submissions, 4);
  assert.ok(!links[0]!.textContent.includes("limit="));
  nodes.file = { files: [] };
  query.value = "private edit";
  (nodes.lookup as { oninput(event: object): void }).oninput({ target: query });
  assert.equal(location.href, "https://sandbaseai.github.io/cli/catalog/?shell=cmd&client=cursor");
  assert.ok(!JSON.stringify(history.state).includes("private edit"));
  nodes.file = { files: [{}] };
  const saved = history.state;
  pageshow();
  assert.equal(submissions, 4, "local files must not trigger an automatic search");
  nodes.file = { files: [] };
  history.state = saved;
  const beforeBack = submissions;
  query.value = "web search";
  pageshow();
  assert.equal(submissions, beforeBack + 1);
  assert.equal(history.state.catalogPosition, undefined);
  pageshow();
  assert.equal(submissions, beforeBack + 1);

  type.value = sort.value = "";
  free.checked = false;
  query.value = "private term";
  followResult();
  assert.match(JSON.stringify(history.state), /"commandsOpen":true/);
  assert.ok(!JSON.stringify(history.state).includes(query.value));
  query.value = "";
  pageshow();
  assert.equal(submissions, beforeBack + 1, "missing restored filters must not trigger a full listing");
  followResult();
  pageshow();
  assert.equal(submissions, beforeBack + 2, "restore an intentionally unfiltered listing");
  assert.equal(history.state.catalogPosition, undefined);
});

test("both calculators share rates and apply whole-request input thresholds", async () => {
  const { readFile } = await import("node:fs/promises");
  const { runInNewContext } = await import("node:vm");
  const script = await readFile("docs/assets/text-cost.js", "utf8");
  let first = "";
  for (const lang of ["", "zh/"]) {
    const html = await readFile("docs/" + lang + "text-cost/index.html", "utf8");
    assert.ok(html.includes('<script id="calculator">' + script + '</script>'));
    assert.ok(html.includes('<style id="guide">' + await readFile("docs/assets/guide.css", "utf8") + '</style>'));
    const data = html.match(/id="text-prices">(.+?)<\/script>/)?.[1];
    assert.ok(data);
    if (first) assert.equal(data, first);
    first = data;
    const table = JSON.parse(data);
    assert.ok(Object.keys(table.models).length);
    const field = (valueAsNumber: number) => ({ valueAsNumber, validity: { valid: true }, addEventListener() {} });
    const nodes = {
      "text-prices": { textContent: JSON.stringify({ generated_at: table.generated_at,
        models: { "a/b": { tiers: [[0, 1, 2], [100, 3, 4]], context: 200 } } }) },
      "estimate-model": { href: "", textContent: "", hidden: true },
      "adjust-count": { hidden: true, textContent: "", onclick() {} }, error: { textContent: "" },
      tier: { textContent: "" }, share: field(0), filter: { value: "", addEventListener() {} }, input: field(100), output: field(50), language: { href: "https://example.org/" },
      model: { add() {}, addEventListener() {} }, inspect: { href: "" }, estimate: { textContent: "" }, details: { hidden: false }
    };
    const warning = { hidden: true, textContent: "" };
    const linkWarning = { hidden: true, textContent: "" };
    Object.assign(nodes, { "snapshot-warning": warning, "link-warning": linkWarning });
    const run = (search = "?model=a/b", hash = "#catalog=2026-12-26T01:00:00Z") => runInNewContext(script, {
      URLSearchParams, URL, Option: class {}, location: { search, hash },
      document: { documentElement: { lang }, getElementById: (id: keyof typeof nodes) => nodes[id] ?? {} }
    });
    run();
    assert.equal(warning.hidden, false);
    assert.match(warning.textContent, /2026-12-26T01:00:00Z/);
    assert.equal(new URLSearchParams(new URL(nodes.language.href).hash.slice(1)).get("catalog"), "2026-12-26T01:00:00Z");
    assert.equal(nodes.estimate.textContent, "$0.0005");
    assert.match(nodes.tier.textContent, /99 .*\$0\.000199\n100 .*\$0\.0005/);
    assert.equal(nodes.inspect.href, "../?model=a%2Fb&input=" + nodes.input.valueAsNumber + "&output=50#inspect");
    assert.deepEqual(nodes["estimate-model"], {
      href: "https://sandbaseai.github.io/cli/" + lang + "catalog/?input=100&output=50#filters=q=a%2Fb", textContent: "a/b", hidden: false
    });
    for (const sdk of ["js", "go"]) {
      run("?model=a/b&lang=" + sdk);
      for (const link of [nodes.inspect.href, nodes.language.href, nodes["estimate-model"].href]) {
        assert.equal(new URL(link, "https://example.org/").searchParams.get("lang"), sdk);
      }
    }
    for (const invalid of ["unknown", "js&lang=go"]) {
      run("?model=a/b&lang=" + invalid);
      assert.ok(!nodes.inspect.href.includes("lang="));
    }
    nodes.input.valueAsNumber = 99;
    run();
    assert.equal(nodes.estimate.textContent, "$0.000199");
    assert.match(nodes.tier.textContent, /99 .*\$0\.000199\n100 .*\$0\.0005/);
    nodes.input.valueAsNumber = 151;
    run();
    assert.match(nodes.error.textContent, / 1 token/);
    assert.match(nodes["adjust-count"].textContent, /49 token/);
    assert.equal(nodes.output.valueAsNumber, 50);
    assert.equal(nodes["adjust-count"].hidden, false);
    assert.equal(nodes.estimate.textContent, "");
    assert.ok(nodes.details.hidden);
    nodes.input.valueAsNumber = 99;
    for (const query of ["?input=99&output=0", "?model=&input=99&output=0"]) {
      run(query);
      assert.equal(nodes.estimate.textContent, "");
      assert.ok(nodes.details.hidden && !linkWarning.hidden);
      assert.match(linkWarning.textContent, /model ID|模型 ID/);
      assert.equal(new URL(nodes.language.href).searchParams.get("model"), "");
    }
    run("?model=a/b&model=private");
    assert.deepEqual(nodes["estimate-model"], { href: "", textContent: "", hidden: true });
    assert.ok(nodes.details.hidden && !linkWarning.hidden);
    assert.ok(!linkWarning.textContent.includes("private"));
    for (const hash of ["#compare&filter=", "#compare&fitler=free", "#compare&filter=a&filter=b"]) {
      run("?model=a/b", hash);
      assert.ok(nodes.details.hidden && !linkWarning.hidden);
      assert.ok(new URL(nodes.language.href).hash.includes("refilter=1"));
    }
    run("?model=a/b&filter=free", "#compare");
    assert.ok(nodes.details.hidden && !linkWarning.hidden);
    for (const query of ["input=99&input=100&output=0", "output=0", "input=1e2&output=0"]) {
      const input = Object.assign(nodes.input, { value: "99" });
      input.validity.valid = false;
      run("?model=a/b&" + query);
      assert.equal(input.value, "");
      assert.ok(nodes.details.hidden && !linkWarning.hidden);
    }
    const restore = { hidden: true, textContent: "", onclick() {} };
    Object.assign(nodes, { "restore-counts": restore, "count-warning": { textContent: "Invalid" } });
    const input = Object.assign(nodes.input, {
      type: "text", value: "", selectionStart: 0, selectionEnd: 3, focus() {},
      setCustomValidity(message: string) { nodes.input.validity.valid = !message; },
      setAttribute() {}, onpaste(_event: object) {}
    });
    run("?model=a/b&input=100&output=50");
    input.onpaste({ cancelable: true, preventDefault() {}, clipboardData: { getData: () => "private-value" } });
    assert.ok(nodes.details.hidden && !restore.hidden);
    assert.equal(nodes.estimate.textContent, "");
    assert.match(restore.textContent, /100/);
    assert.ok(!restore.textContent.includes("private"));
    nodes.output.valueAsNumber = 20;
    restore.onclick();
    assert.ok(restore.hidden);
    assert.equal(input.value, "100");
    assert.equal(nodes.estimate.textContent, "$0.00038");
    const output = Object.assign(nodes.output, {
      type: "text", value: "", focus() {}, select() {}, setAttribute() {},
      setCustomValidity(message: string) { nodes.output.validity.valid = !message; }
    });
    run("?model=a/b&input=151&output=50");
    nodes["adjust-count"].onclick();
    assert.equal(output.value, "49");
    assert.ok(!restore.hidden && !nodes.details.hidden);
    assert.match(restore.textContent, /50$/);
    restore.onclick();
    assert.equal(output.value, "50");
    assert.ok(restore.hidden && nodes.details.hidden);
    assert.equal(nodes.estimate.textContent, "");
  }
});

test("request comparison sorts by the active tier and excludes over-limit models", async () => {
  const { readFile } = await import("node:fs/promises");
  const { runInNewContext } = await import("node:vm");
  const script = await readFile("docs/assets/text-cost.js", "utf8");
  let focused = "";
  class Node {
    children: Node[] = [];
    ariaCurrent = "";
    ariaDescription = "";
    onclick() {}
    focus() { focused = this.textContent; }
    scrollIntoView() {}
    querySelector() { return this.children.map(item => item.children[0]).find(button => button?.ariaCurrent === "true"); }
    textContent = "";
    append(...items: Node[]) { this.children.push(...items); }
    replaceChildren() { this.children = []; }
  }
  let update!: () => void;
  const ranking = new Node();
  let copied = "";
  const compareShare = { disabled: false, onclick: async () => {} };
  const navigator = { clipboard: { async writeText(value: string) { copied = value; } } };
  const input = { valueAsNumber: 99, validity: { valid: true },
    addEventListener(_: string, fn: () => void) { update = fn; } };
  const nodes = {
    "text-prices": { textContent: JSON.stringify({ generated_at: "2026-12-27", models: {
      "a/b": { tiers: [[0, 1, 1], [100, 5, 5]], context: 101 },
      "c/d": { tiers: [[0, 2, 2]], context: 100 }
    } }) },
    "offline-comparison": { open: true, ontoggle() {} },
    "command-status": { textContent: "" },
    "command-manual": { hidden: true, value: "", select() {} },
    "compare-python": { textContent: "" }, "copy-python": { onclick: async () => {} },
    "request-size": { textContent: "" }, coverage: { textContent: "" }, "recover-comparison": { hidden: true, textContent: "" },
    "return-ranking": { hidden: true, onclick() {} }, result: { focus() {} },
    compare: { open: false, ontoggle() {} }, "compare-share": compareShare, ranking, input, language: { href: "https://example.org/" },
    output: { ...input, valueAsNumber: 0, addEventListener() {} }, model: { add() {}, addEventListener() {} },
    filter: { value: "", addEventListener() {}, focus() { focused = "filter"; }, scrollIntoView() {} }, share: { addEventListener() {} }
  };
  runInNewContext(script, { URLSearchParams, URL, navigator, Option: class {}, location: { search: "?model=a/b&extra=private", hash: "#compare" },
    document: { documentElement: { lang: "en" }, createElement: () => new Node(),
      getElementById: (id: keyof typeof nodes) => nodes[id] ?? {} } });
  const ids = () => ranking.children.map(item => item.children[0]!.textContent);
  assert.deepEqual(ids(), ["a/b", "c/d"]);
  assert.equal(nodes["request-size"].textContent, "99 input · 0 output tokens");
  assert.equal(ranking.children[0]!.children[2]?.textContent, "Next tier at 100 input tokens: $0.0005 total");
  assert.equal(ranking.children[1]!.children.length, 2);
  assert.match(ranking.children[0]!.children[0]!.ariaDescription, /\$0\.000099 USD.*Next tier/);
  const keydown = Reflect.get(nodes.compare, "onkeydown");
  const escape = { key: "Escape", target: { closest: () => true }, preventDefault() {} };
  keydown({ ...escape, isComposing: true });
  keydown({ ...escape, target: { closest: () => false } });
  assert.notEqual(focused, "filter");
  keydown(escape);
  assert.equal(focused, "filter");
  assert.equal(nodes.compare.open, true);
  nodes.output.valueAsNumber = 2;
  update();
  assert.equal(ranking.children[0]!.children.length, 2);
  nodes.output.valueAsNumber = 0;
  update();
  assert.equal(ranking.querySelector()?.textContent, "a/b");
  ranking.children[0]!.children[0]!.onclick();
  assert.equal(nodes.compare.open, false);
  assert.equal(nodes["return-ranking"].hidden, false);
  nodes["return-ranking"].onclick();
  assert.equal(nodes["return-ranking"].hidden, true);
  nodes.compare.ontoggle();
  assert.equal(focused, "a/b");
  assert.equal(nodes["return-ranking"].hidden, true);
  input.valueAsNumber = 100;
  update();
  assert.deepEqual(ids(), ["c/d", "a/b"]);
  assert.equal(ranking.querySelector()?.textContent, "a/b");
  assert.equal(ranking.children[1]!.children[0]!.ariaCurrent, "true");
  assert.equal(ranking.children[1]!.children[2]?.textContent, "Tier from 100 input tokens");
  nodes.compare.open = false;
  update();
  assert.equal(nodes["return-ranking"].hidden, false);
  nodes["return-ranking"].onclick();
  nodes.compare.ontoggle();
  assert.equal(focused, "a/b");
  assert.equal(ranking.children[1]!.children[1]!.textContent, "$0.0005");
  assert.equal(nodes["request-size"].textContent, "100 input · 0 output tokens");
  input.valueAsNumber = 101;
  update();
  assert.deepEqual(ids(), ["a/b"]);
  nodes.filter.value = "A/";
  update();
  await compareShare.onclick();
  assert.equal(copied, "https://sandbaseai.github.io/cli/text-cost/?input=101&output=0#compare&filter=a%2F&catalog=2026-12-27");
  assert.equal(new URL(nodes.language.href).hash, "#compare&filter=a%2F");
  const expected = "python3 examples/python/estimate_text.py '" + copied + "'";
  await nodes["copy-python"].onclick();
  assert.equal(copied, expected);
  const offline = nodes["offline-comparison"];
  const write = navigator.clipboard.writeText;
  let deny!: () => void;
  navigator.clipboard.writeText = () => new Promise<void>((_, reject) => { deny = () => reject(new Error("denied")); });
  const pending = nodes["copy-python"].onclick();
  offline.open = false;
  offline.ontoggle();
  offline.open = true;
  offline.ontoggle();
  deny();
  await pending;
  assert.equal(nodes["command-status"].textContent, "");
  assert.equal(nodes["command-manual"].hidden, true);
  navigator.clipboard.writeText = async () => { throw new Error("denied"); };
  await nodes["copy-python"].onclick();
  assert.equal(nodes["command-manual"].value, expected);
  offline.open = false;
  offline.ontoggle();
  assert.equal(nodes["command-manual"].value, "");
  assert.equal(nodes["command-manual"].hidden, true);
  navigator.clipboard.writeText = write;
  nodes.compare.open = false;
  update();
  assert.equal(new URL(nodes.language.href).hash, "#filter=a%2F");
  nodes.compare.open = true;
  input.valueAsNumber = 105;
  update();
  assert.equal(ranking.querySelector(), undefined);
  assert.match(nodes.coverage.textContent, /101 tokens.*at least 4 tokens/);
  assert.equal(nodes["recover-comparison"].textContent, "Set input to 101 tokens");
  input.valueAsNumber = 100;
  nodes.output.valueAsNumber = 2;
  update();
  assert.match(nodes.coverage.textContent, /at least 1 token\./);
  assert.equal(nodes["recover-comparison"].textContent, "Set output to 1 token");
  input.valueAsNumber = 105;
  nodes.output.valueAsNumber = 105;
  update();
  assert.equal(nodes["recover-comparison"].textContent, "Edit both token counts");
  nodes.output.valueAsNumber = 0;
  update();
  assert.equal(nodes["recover-comparison"].hidden, false);
  assert.ok(compareShare.disabled);
  Object.assign(nodes.model, { value: "" });
  nodes.filter.value = "missing";
  update();
  assert.match(nodes.coverage.textContent, /No text prices match/);
  assert.ok(!nodes.language.href.includes("missing"));
  assert.equal(new URL(nodes.language.href).hash, "#compare&refilter=1");
  const switched = new URL(nodes.language.href);
  nodes.filter.value = "";
  input.valueAsNumber = 99;
  runInNewContext(script, { URLSearchParams, URL, navigator, Option: class {}, location: switched,
    document: { documentElement: { lang: "zh-CN" }, createElement: () => new Node(),
      getElementById: (id: keyof typeof nodes) => nodes[id] ?? {} } });
  assert.deepEqual(ids(), []);
  assert.match(nodes.coverage.textContent, /之前的筛选/);
  assert.ok(compareShare.disabled);
  nodes.filter.value = "a/";
  update();
  assert.deepEqual(ids(), ["a/b"]);
  assert.equal(new URL(nodes.language.href).hash, "#compare&filter=a%2F");
  input.validity.valid = false;
  update();
  assert.ok(compareShare.disabled);
  assert.equal(nodes["compare-python"].textContent, "");
  assert.deepEqual(ids(), []);
});

test("every sitemap page has reciprocal language links and a localized share preview", async () => {
  const { readFile, readdir } = await import("node:fs/promises");
  const root = "https://sandbaseai.github.io/cli/";
  const files = (await readdir("docs", { recursive: true })).map(f => f.replaceAll("\\", "/"))
    .filter(f => f.endsWith("index.html"));
  const sitemap = await readFile("docs/sitemap.xml", "utf8");
  const urls = files.map(f => root + f.slice(0, -"index.html".length));
  assert.deepEqual([...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]).sort(), [...urls].sort());
  const mark = "assets/sandbase.svg";
  const inlineMark = "data:image/svg+xml;base64," + (await readFile("docs/" + mark)).toString("base64");
  for (const [i, file] of files.entries()) {
    const html = await readFile("docs/" + file, "utf8");
    const path = file.replace(/^zh\//, "").replace(/index\.html$/, "");
    const icon = html.match(/<link rel="icon" href="([^"]+)"/)?.[1];
    const logo = html.match(/<header[^>]*>[\s\S]*?<img src="([^"]+)"/)?.[1];
    assert.ok(icon && logo, file);
    const expected = path === "text-cost/" ? inlineMark : root + mark;
    for (const src of [icon, logo]) assert.equal(new URL(src, urls[i]).href, expected, file);
    assert.ok(html.includes('rel="canonical" href="' + urls[i] + '"'), file);
    for (const lang of ["en", "zh-CN", "x-default"]) {
      const url = root + (lang === "zh-CN" ? "zh/" : "") + path;
      assert.ok(urls.includes(url) && html.includes('hreflang="' + lang + '" href="' + url + '"'), file);
    }
    const meta = (key: string) => html.match(new RegExp('(?:name|property)="' + key + '" content="([^"]+)"'))?.[1];
    const copyLabels = [...html.matchAll(/data-copy="([^"]*)"/g)].map(match => match[1]);
    assert.equal(new Set(copyLabels).size, copyLabels.length, file);
    assert.ok(copyLabels.every(label => label?.trim() && !/^(Copy|复制)$/i.test(label.trim())), file);
    assert.equal(meta("og:url"), urls[i]);
    const skip = html.match(/<body[^>]*>\s*<a class="skip"[^>]*href="#([^"]+)"/)?.[1];
    assert.ok(skip && html.includes('id="' + skip + '"'), file);
    assert.equal(meta("og:site_name"), "SandBase CLI", file);
    assert.equal(meta("og:locale"), file.startsWith("zh/") ? "zh_CN" : "en_US");
    assert.equal(meta("og:locale:alternate"), file.startsWith("zh/") ? "en_US" : "zh_CN", file);
    const headPrefix = html.split(/<style\b|<script\b|<\/head>/, 1)[0]!;
    for (const key of ["og:url", "og:image", "twitter:image", "twitter:image:alt"]) {
      assert.ok(headPrefix.includes('="' + key + '"'), file + " " + key);
    }
    const slug = file.slice(0, -"index.html".length).slice(0, -1).replaceAll("/", "-") || "home";
    const card = "assets/social/" + slug + ".png";
    const bytes = await readFile("docs/" + card);
    assert.equal(bytes.toString("hex", 0, 8), "89504e470d0a1a0a");
    const width = bytes.readUInt32BE(16);
    const height = bytes.readUInt32BE(20);
    assert.deepEqual([width, height], [1200, 630], file);
    assert.equal(meta("og:image:type"), "image/png");
    assert.equal(meta("og:image:width"), String(width));
    assert.equal(meta("og:image:height"), String(height));
    assert.equal(meta("twitter:card"), "summary_large_image");
    for (const prefix of ["og", "twitter"]) {
      assert.equal(meta(prefix + ":image"), root + card);
      assert.equal(meta(prefix + ":image:alt"), meta("og:title"), file);
      assert.ok(meta(prefix + ":title") && meta(prefix + ":description"));
      if (path) {
        assert.equal(meta(prefix + ":title"), html.match(/<title>(.*?)<\/title>/)?.[1]);
        assert.equal(meta(prefix + ":description"), meta("description"));
      }
    }
  }
});

test("estimate links use public URLs and discard unrelated parameters, including offline", async () => {
  const { readFile } = await import("node:fs/promises");
  const { runInNewContext } = await import("node:vm");
  const script = await readFile("docs/assets/text-cost.js", "utf8");
  for (const lang of ["en", "zh-CN"]) {
    let click!: () => Promise<void>;
    let copied = "";
    const manual = { hidden: true, value: "", select() {} };
    const field = (valueAsNumber: number) => ({ valueAsNumber, validity: { valid: true }, addEventListener() {} });
    const nodes = {
      "text-prices": { textContent: JSON.stringify({ generated_at: "2026-12-27T12:27:24Z", models: { "a/b:free": { tiers: [[0, 0, 0]] } } }) },
      input: { ...field(20), value: "2e1" }, output: { ...field(0), value: "0.0" }, filter: { value: "", addEventListener() {} }, manual,
      "python-launcher": { checked: false, onchange() {} }, "compare-python-launcher": { checked: false },
      python: { textContent: "" }, "copy-estimate-python": { onclick: async () => {} },
      "estimate-command-manual": { ...manual }, status: { textContent: "" }, "estimate-command-status": { textContent: "" },
      language: { href: "file:///local/example.html" }, model: { ...field(0), add() {} },
      details: { hidden: true }, share: { addEventListener(_: string, fn: typeof click) { click = fn; } }
    };
    const navigator = { clipboard: { async writeText(value: string) { copied = value; } } };
    runInNewContext(script, {
      URLSearchParams, URL, navigator, Option: class {}, location: { search: "?model=a/b:free&extra=private&shell=cmd&client=cursor", hash: "#catalog=2020-01-01T00:00:00Z" },
      document: { documentElement: { lang }, getElementById: (id: keyof typeof nodes) => nodes[id] ?? {} }
    });
    await click();
    const base = "https://sandbaseai.github.io/cli/" + (lang === "en" ? "" : "zh/");
    const link = base + "text-cost/?model=a%2Fb%3Afree&input=20&output=0#catalog=2026-12-27T12%3A27%3A24Z";
    assert.equal(copied, link);
    await nodes["copy-estimate-python"].onclick();
    assert.equal(copied, "python3 examples/python/estimate_text.py '" + link + "'");
    assert.equal(nodes.status.textContent, "");
    assert.ok(nodes["estimate-command-status"].textContent);
    assert.equal(nodes.python.textContent, copied);
    const counts = new URL(nodes.language.href).searchParams;
    assert.equal(counts.get("input"), "20");
    assert.equal(counts.get("output"), "0");
    nodes["python-launcher"].checked = true;
    nodes["python-launcher"].onchange();
    assert.equal(nodes["compare-python-launcher"].checked, true);
    assert.equal(new URL(nodes.language.href).searchParams.get("python"), "py");
    assert.equal(new URL(nodes.language.href).searchParams.get("shell"), "cmd");
    assert.equal(new URL(nodes.language.href).searchParams.get("client"), "cursor");
    await click();
    assert.equal(copied, link);
    await nodes["copy-estimate-python"].onclick();
    assert.equal(copied, "py -3 examples/python/estimate_text.py '" + link + "'");
    assert.equal(nodes.python.textContent, copied);
    navigator.clipboard.writeText = async () => { throw new Error("denied"); };
    await click();
    assert.equal(manual.hidden, false);
    assert.equal(manual.value, link);
    await nodes["copy-estimate-python"].onclick();
    assert.equal(manual.hidden, true);
    assert.equal(nodes["estimate-command-manual"].value, copied);
  }
});

test("localized troubleshooting headings have matching deep links", async () => {
  const { readFile } = await import("node:fs/promises");
  const guides = ["codex", "cursor", "claude-code", "minimax-code", "rovo", "hermes", "openclaw", "gemini-cli"];
  for (const path of ["search", "windows", "api-key", "free-models", ...guides.map(id => "guides/" + id)]) {
    const pairs = [];
    for (const lang of ["", "zh/"]) {
      const html = await readFile("docs/" + lang + path + "/index.html", "utf8");
      const ids = [...html.matchAll(/<h[23] id="([^"]+)"/g)].map(m => m[1]);
      assert.ok(ids.length && new Set(ids).size === ids.length);
      if (path === "search") {
        const home = await readFile("docs/" + lang + "index.html", "utf8");
        assert.ok(home.includes('href="search/#coming-soon"'));
        assert.ok(html.includes('href="../catalog/#filters=type=multimodal"'));
        assert.ok(ids.includes("coming-soon"));
        const intro = html.split("<h1>")[1]!.split("<nav")[0]!;
        assert.ok(intro.includes('href="../catalog/"'));
        assert.ok(intro.includes("<code>sandbase inspect</code>"));
        const navigation = html.split('<nav class="guide-sections"')[1]!.split("</nav>")[0]!;
        assert.deepEqual([...navigation.matchAll(/href="#([^"]+)"/g)].map(m => m[1]), ids);
        const terminal = html.split('<h2 id="terminal">')[1]!.split("<h2")[0]!;
        assert.ok(terminal.includes('href="../#connect"') && terminal.includes('href="../api-key/#format"'));
        const embeddings = html.split('<h2 id="embeddings">')[1]?.split("<h2")[0] ?? "";
        for (const token of ['href="../catalog/#filters=type=embedding"', "search -t embedding", "POST /v1/embeddings",
          "data[0].embedding", "openai/text-embedding-3-large.md#call-it", "alibaba/text-embedding-v4.md#call-it"]) {
          assert.ok(embeddings.includes(token), token);
        }
        const inspect = html.split('<h2 id="inspect">')[1]?.split("<h2")[0] ?? "";
        assert.ok(inspect.includes("inspect exa/search --json"));
        assert.ok(inspect.includes('href="../api-quota/?model=exa%2Fsearch"'));
        assert.ok(inspect.includes('href="../text-cost/#compare"'));
        const section = html.split('<h2 id="coming-soon">')[1]?.split("<h2")[0] ?? "";
        for (const token of ['"status": "coming_soon"', "example_arguments", "<code>cli</code>"]) {
          assert.ok(section.includes(token));
        }
      }
      if (path === "api-key") {
        assert.ok(ids.includes("sdk") && html.includes("GET /v1/models"));
        assert.ok(html.includes('href="#curl"'));
        assert.equal(html.split('data-model-link href="../#inspect"').length - 1, 2);
        for (const id of ["format", "http-401", "curl"]) assert.ok(ids.includes(id));
        const format = html.split('<h2 id="format">')[1]?.split("<h2")[0] ?? "";
        for (const anchor of ["powershell", "shell", "sdk-auth"]) {
          assert.ok(ids.includes(anchor) && format.includes('href="#' + anchor + '"'));
        }
        const check = html.split('<h3 id="curl">')[1]?.split("</pre>")[0] ?? "";
        assert.ok(check.includes("curl -q") && check.includes("-H @-"));
        assert.ok(check.includes("https://api.sandbase.ai/v1/models"));
        assert.ok(check.includes("SANDBASE_API_KEY:?"));
        assert.ok(!check.split("curl -q")[1]?.includes("$SANDBASE_API_KEY"));
        for (const sdk of ["python", "go", "typescript"]) {
          assert.ok(html.includes("/sdk/" + sdk + "/README.md#check-your-api-key"));
          assert.ok(html.includes("/sdk/" + sdk + "/README.md#check-your-installation"));
        }
      }
      if (path.startsWith("guides/")) {
        for (const id of ids) assert.ok(html.includes('href="#' + id + '"'));
      }
      pairs.push(ids);
    }
    assert.deepEqual(pairs[0], pairs[1], path);
  }
});

test("data API quota guides distinguish eligibility from remaining calls without running a tool", async () => {
  const { readFile } = await import("node:fs/promises");
  for (const lang of ["", "zh/"]) {
    const guide = await readFile("docs/" + lang + "api-quota/index.html", "utf8");
    assert.deepEqual([...guide.matchAll(/<pre data-copy="[^"]+"><code(?: id="quota-command")?>(.*?)<\/code>/g)].map(m => m[1]), [
      "npx -y @sandbaseai/cli@latest inspect app-store/search --json",
      "npx -y @sandbaseai/cli@latest balance --json",
      "npx -y @sandbaseai/cli@latest runs list",
      "npx -y @sandbaseai/cli@latest runs get -r RUN_ID",
    ]);
    assert.ok(guide.includes('<form id="quota-picker" hidden>'));
    assert.ok(guide.includes('<label for="quota-api">'));
    assert.ok(guide.includes('<label for="quota-filter">'));
    assert.ok(guide.includes('id="quota-matches" role="status"'));
    assert.ok(guide.includes('<a hidden id="quota-recovery" data-model-link data-fixed-model href="../catalog/">'));
    assert.ok(guide.includes('<select id="quota-api" required'));
    assert.ok(guide.includes('id="catalog-entry" data-model-link data-fixed-model'));
    assert.ok(guide.includes('data-model-link data-fixed-model href="../free-models/"'));
    const freePage = await readFile("docs/" + lang + "free-models/index.html", "utf8");
    for (const target of ['href="../api-quota/"', 'id="free-catalog"', 'href="../"><img']) {
      assert.ok(freePage.includes("data-model-link data-fixed-model " + target));
    }
    assert.ok(guide.includes('data-model-link href="../?return=quota#install"'));
    assert.ok(guide.includes('<main class="quota-guide" id="main" tabindex="-1">'));
    assert.equal(guide.match(/<label class="quota-shell" hidden>.*?<\/label>\s*<pre data-copy=/g)?.length, 3);
    const checks = guide.split('<nav class="quota-checks"')[1]!.split("</nav>")[0]!;
    assert.deepEqual([...checks.matchAll(/href="#([^"]+)"/g)].map(match => match[1]), ["eligibility", "remaining"]);
    for (const anchor of ["eligibility", "remaining", "exhausted", "examples", "chat"]) {
      assert.ok(guide.includes('<h2 id="' + anchor + '">'));
    }
    const recovery = guide.split('<h2 id="http-503">')[1]!.split("<h2")[0]!;
    for (const text of ["upstream_error", "inspect", "run_id", "request_id", "SANDBASE_API_KEY", "UTC", "upstream_trace", 'id="trace-reader" hidden', 'id="trace-paste"', 'id="trace-result" hidden']) {
      assert.ok(recovery.includes(text), text);
    }
    const sdkExamples = (html: string) => [...html.split('id="trace-help"')[1]!.split('<label for="trace-paste">')[0]!
      .matchAll(/<pre data-copy="[^"]+"><code>([\s\S]*?)<\/code><\/pre>/g)].map(match => match[1]);
    const snippets = sdkExamples(recovery);
    assert.deepEqual(snippets, sdkExamples(freePage));
    assert.equal(snippets.length, 3);
    for (const key of ["err.request_utc", "err.requestUtc", "err.RequestUTC"]) {
      assert.ok(snippets.some(code => code?.includes(key)));
    }
    assert.ok(guide.includes('assets/free-trace.js?v='));
    for (const key of ["pricing.free_quota", "free_api_quota", "remaining", "daily_limit", "resets_at"]) {
      assert.ok(guide.includes("<code>" + key + "</code>"));
    }
    for (const entry of ["", "catalog/", "free-models/"]) {
      const page = await readFile("docs/" + lang + entry + "index.html", "utf8");
      assert.ok(page.includes('href="' + (entry ? "../" : "") + 'api-quota/"'));
    }
  }
});

test("software metadata matches the local installation requirements and canonical language", async () => {
  const { readFile } = await import("node:fs/promises");
  const pkg = JSON.parse(await readFile("package.json", "utf8"));
  for (const lang of ["", "zh/"]) {
    const html = await readFile("docs/" + lang + "index.html", "utf8");
    const app = JSON.parse(html.split('<script type="application/ld+json">')[1]!.split("</script>")[0]!);
    assert.equal(app["@type"], "SoftwareApplication");
    assert.equal(app.inLanguage, lang ? "zh-CN" : "en");
    assert.ok(html.includes('<link rel="canonical" href="' + app.url + '"'));
    assert.equal(app.softwareRequirements, "Node.js " + pkg.engines.node.replace(/^>=/, "") + "+");
    assert.ok(app.description.includes(String(clientCatalog.length)));
    assert.equal(app.description, html.match(/<meta name="description" content="([^"]+)"/)?.[1]);
    assert.ok(html.match(/<title>(.*?)<\/title>/)?.[1]?.includes(lang ? "MCP 服务器" : "MCP server"));
  }
});

test("guide directories lead to client checks and the error page has working recovery links", async () => {
  const { readFile } = await import("node:fs/promises");
  const missing = await readFile("docs/404.html", "utf8");
  assert.ok(missing.includes('name="robots" content="noindex"'));
  for (const lang of ["", "zh/"]) {
    const dir = "docs/" + lang + "guides/";
    const hub = await readFile(dir + "index.html", "utf8");
    for (const route of ["guides/", "catalog/", "sdk-offline/"]) {
      assert.ok(missing.includes('href="/cli/' + lang + route + '"'));
      await readFile("docs/" + lang + route + "index.html");
    }
    const links = [...hub.matchAll(/href="([a-z-]+)\/#(verify|missing-tools|interrupted-run)"/g)];
    assert.equal(links.length, 24);
    for (const [, client, section] of links) {
      const page = await readFile(dir + client + "/index.html", "utf8");
      assert.ok(page.includes('id="' + section + '"'));
      const trail = page.match(/<nav class="breadcrumbs"[^>]*>([\s\S]*?)<\/nav>\s*<h1>/)?.[1] ?? "";
      assert.ok(trail.includes('itemtype="https://schema.org/BreadcrumbList"'));
      // The interactive link carries the selected model. The indexed URL must stay stable.
      assert.ok(trail.includes('<link itemprop="item" href="../">'));
      assert.equal(trail.match(/itemprop="item"/g)?.length, 1);
      assert.ok(trail.includes('<a data-model-link href="../">'));
      assert.deepEqual([...trail.matchAll(/itemprop="position" content="(\d+)"/g)].map(m => m[1]), ["1", "2"]);
      const label = clientCatalog.find(c => c.id === client)?.label;
      assert.ok(trail.includes('<span itemprop="name">' + label + '</span>'));
    }
  }
});

test("each client has one named guide or preselected setup link in each language", async () => {
  const { readFile } = await import("node:fs/promises");
  for (const lang of ["", "zh/"]) {
    const html = await readFile("docs/" + lang + "guides/index.html", "utf8");
    const links = [...html.matchAll(/<a data-model-link href="([^"]+)">([^<]+)<\/a>/g)];
    const diagnostics = html.split('<p class="clients" data-diagnostics>')[1]!.split("</p>")[0]!;
    for (const { id, label, delivery } of clientCatalog) {
      const targets = links.filter(m => m[2] === label).map(m => m[1]);
      assert.equal(targets.length, 1, label);
      assert.equal(diagnostics.includes("?client=" + id + "#connect"), delivery === "adapter" && targets[0] !== id + "/", id);
      assert.ok(targets[0] === id + "/" || targets[0] === "../?client=" + id + "#connect", label);
    }
  }
});

test("localized task pages and assistant index link to matching tutorials", async () => {
  const { readFile } = await import("node:fs/promises");
  const index = await readFile("docs/llms.txt", "utf8");
  for (const [page, repo, path] of [
    ["guides", "cli", "handbook/first-client"],
    ["api-quota", "cli", "handbook/price-check"],
    ["search", "sandbase", "docs/guides/media-selection"],
    ["search", "sandbase", "docs/guides/semantic-search"],
  ]) {
    for (const lang of ["", "zh/"]) {
      const file = path + (lang ? ".zh-CN.md" : ".md");
      const html = await readFile("docs/" + lang + page + "/index.html", "utf8");
      assert.ok(html.includes('href="https://github.com/sandbaseai/' + repo + '/blob/main/' + file + '"'), file);
      assert.ok(index.includes("https://raw.githubusercontent.com/sandbaseai/" + repo + "/main/" + file), file);
      if (repo === "cli") assert.ok(await readFile(file, "utf8"));
    }
  }
});

test("offline example choices survive reload and changing records does not carry the old ID", async () => {
  const { readFile } = await import("node:fs/promises");
  const { runInNewContext } = await import("node:vm");
  const script = await readFile("docs/assets/setup.js", "utf8");
  let address = "https://example.org/sdk-offline/?model=a%2Fb%3Afree&extra=private";
  function openGuide(snapshot?: object[]) {
    const source = { focused: false, focus() { this.focused = true; }, hidden: false, href: "", removeAttribute() { this.href = ""; } };
    const warning = { hidden: true, textContent: "" };
    const button = { disabled: false, onclick() {} };
    const retry = { hidden: true, querySelector: () => button };
    const status = { textContent: "" };
    const manual = { hidden: false };
    const panel = { hidden: false, querySelector: () => code };
    const requests: string[] = [];
    const language = { value: "", onchange() {} };
    const windows = { checked: false, onchange() {} };
    const code = { textContent: "", parentElement: {} };
    const catalog = new URL("https://example.org/catalog/");
    const home = new URL("https://example.org/");
    const result = new URL("https://example.org/catalog/#sdk");
    const nodes = new Map<string, object>([
      ["#example-home", home], ["#example-result", result],
      ["#example-retry", retry], ["#example-status", status], ["#example-source", source], ["#example-error", warning], ["#example-manual", manual],
      ["#example-check", panel], ["#example-id", {}],
      ["#example-options", {}], ["#example-powershell", {}], ["#example-language", language],
      ["#example-windows", windows], ["#example-catalog", catalog],
      ["header a[lang]", new URL("https://example.org/zh/sdk-offline/")]
    ]);
    runInNewContext(script, {
      URL, URLSearchParams, location: new URL(address), window: { addEventListener() {} },
      history: { replaceState(_: unknown, title: string, url: URL) { address = url.href; } },
      navigator: {}, TextDecoder, fetch: async (url: URL) => {
        requests.push(url.href);
        if (!snapshot) throw new Error("offline");
        return Response.json({ models: snapshot });
      },
      document: { activeElement: button, currentScript: { src: "https://example.org/assets/setup.js" }, documentElement: { lang: "en" }, getElementById: () => null,
        querySelector: (s: string) => nodes.get(s), querySelectorAll: () => [] }
    });
    return { language, windows, code, catalog, home, result, source, status, warning, panel, manual, requests, retry, button };
  }
  const guide = openGuide();
  guide.language.value = "go";
  guide.language.onchange();
  guide.windows.checked = true;
  guide.windows.onchange();
  assert.equal(new URL(address).hash, "#examples");
  assert.ok(!address.includes("private"));
  assert.equal(guide.catalog.searchParams.get("model"), null);
  assert.equal(guide.catalog.searchParams.get("lang"), "go");
  assert.equal(openGuide().code.textContent, "py -3 -I examples/python/check_example.py a/b:free --language go");
  assert.equal(guide.home.search, new URL(address).search);
  assert.equal(guide.result.hash, "#filters=q=a%2Fb%3Afree");
  address = "https://example.org/sdk-offline/?lang=js&client=cursor&shell=cmd&extra=private#js";
  const generic = openGuide();
  assert.equal(generic.result.href, generic.catalog.href + "#sdk");
  assert.equal(generic.home.search, "?lang=js&shell=cmd&client=cursor");
  assert.equal(generic.result.search, generic.home.search);

  address = "https://example.org/sdk-offline/?model=demo%2Ftest&lang=go";
  for (const row of [{ name: "demo/test", status: "coming_soon" }, { name: "demo/test", tags: ["coming-soon"] }, { name: "other/id" }]) {
    const stale = openGuide([{ ...row, type: "llm" }, { name: "demo/other", type: "llm" }]);
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(stale.requests, ["https://example.org/assets/search-v2-summary.json.gz"]);
    assert.ok(stale.source.hidden && stale.panel.hidden && stale.manual.hidden && !stale.warning.hidden);
    assert.match(stale.warning.textContent, row.name === "demo/test" ? /Coming soon/ : /not found/);
    assert.equal(stale.result.href, stale.catalog.href);
    assert.equal(stale.catalog.hash, row.name === "demo/test" ? "#filters=q=demo%2F&type=llm" : "");
    assert.equal(stale.catalog.searchParams.get("lang"), "go");
  }
  const active = openGuide([{ name: "demo/test", type: "api" }]);
  const offline = openGuide();
  const rows: object[] = [];
  const empty = openGuide(rows);
  assert.match(active.status.textContent, /Checking/);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(active.status.textContent, "");
  for (const guide of [offline, empty]) {
    assert.match(guide.status.textContent, /locally/);
    assert.match(guide.code.textContent, /demo\/test --language go/);
  }
  assert.ok(active.retry.hidden && !empty.retry.hidden && !offline.retry.hidden);
  rows.push({ name: "demo/test", type: "api" });
  empty.button.onclick();
  empty.button.onclick();
  assert.equal(empty.requests.length, 2);
  await new Promise(resolve => setImmediate(resolve));
  assert.ok(empty.retry.hidden && !empty.source.hidden && empty.source.focused);
  assert.equal(empty.status.textContent, "");
  assert.ok(!active.source.hidden && !active.panel.hidden && active.warning.hidden);
  assert.ok(active.source.href.endsWith("/demo/test.md#call-it"));
  assert.ok(offline.source.hidden && !offline.panel.hidden && offline.warning.hidden);
});

test("both offline SDK guides keep every copied check at the repository root", async () => {
  const { readFile } = await import("node:fs/promises");
  for (const lang of ["", "zh/"]) {
    const page = await readFile("docs/" + lang + "sdk-offline/index.html", "utf8");
    assert.ok(page.includes("go -C sdk/go env GOWORK"));
    assert.ok(page.includes("GOWORK=off go -C sdk/go test ./..."));
    assert.ok(page.includes("https://github.com/sandbaseai/sandbase/tree/main/sdk/go#go-get-timeout"));
    assert.deepEqual([...page.matchAll(/<pre data-copy="[^"]+"><code>([^<]+)<\/code>/g)].map(m => m[1]), [
      "python3 -S -m unittest discover -s sdk/python/tests",
      "py -3 -S -m unittest discover -s sdk/python/tests",
      "node --test --import ./sdk/typescript/build-offline.mjs sdk/typescript/test/client.test.mjs",
      "go -C sdk/go test ./...",
      "python3 -I examples/python/check_example.py exa/search",
      "py -3 -I examples/python/check_example.py exa/search",
      "python3 -m py_compile sdk/python/example.py",
      "node --check sdk/typescript/example.mjs",
      "go -C sdk/go vet ../../example.go",
    ]);
  }
});

test("the SDK handoff offers shell checks that reject malformed keys before curl", async () => {
  const { readFile } = await import("node:fs/promises");
  const { spawnSync } = await import("node:child_process");
  for (const lang of ["", "zh/"]) {
    const root = "docs/" + lang;
    const offline = await readFile(root + "sdk-offline/index.html", "utf8");
    const guide = await readFile(root + "api-key/index.html", "utf8");
    for (const section of ["shell", "powershell", "sdk-auth"]) {
      assert.ok(offline.includes('href="../api-key/#' + section + '"'));
      assert.ok(guide.includes('id="' + section + '"'));
    }
    const block = guide.split('<h3 id="curl">')[1]!.split("<pre")[1]!.split("<code>")[1]!.split("</code>")[0]!;
    const command = block.replaceAll("&gt;", ">").replaceAll("&amp;", "&");
    const stub = 'curl() { local line; IFS= read -r line; [[ "$line" == "Authorization: Bearer fixture-only" ]] || return 3; echo mock-request; }';
    for (const shell of ["/bin/bash", "/bin/zsh"]) {
      const run = (key: string) => spawnSync(shell, ["-fc", stub + "\n" + command], {
        encoding: "utf8", env: { HOME: "/nonexistent", PATH: "", SANDBASE_API_KEY: key }, timeout: 3000
      });
      const good = run("fixture-only");
      if ((good.error as NodeJS.ErrnoException | undefined)?.code === "ENOENT") continue;
      assert.equal(good.status, 0, good.stderr);
      assert.equal(good.stdout.trim(), "mock-request");
      for (const key of ["", "Bearer fixture-only", "fixture-only\n", "fixture-only\tvalue"]) {
        const result = run(key);
        assert.notEqual(result.status, 0);
        assert.equal(result.stdout, "");
        assert.match(result.stderr, /Set SANDBASE_API_KEY first|Invalid key format/);
        assert.ok(!result.stderr.includes("fixture-only"));
      }
    }
  }
});

test("offline support extracts only trace fields and clears stale file reads", async () => {
  const { readFile } = await import("node:fs/promises");
  const { runInNewContext } = await import("node:vm");
  let focused = false;
  const paste = { value: "", oninput() {}, focus() { focused = true; } };
  const clearResult = { onclick() {} };
  const input = { files: [] as { size: number; text(): Promise<string> }[], onchange: async () => {} };
  const code = { textContent: "" };
  const result = { hidden: true, querySelector: (s: string) => s === "code" ? code : { dataset: { copy: "Copy" } } };
  const nodes: Record<string, unknown> = {
    "trace-reader": { open: false }, "trace-clear": clearResult, "trace-paste": paste, "trace-file": input, "trace-result": result, "trace-message": {}
  };
  let leave = () => {};
  runInNewContext(await readFile("docs/assets/free-trace.js", "utf8"), {
    TextEncoder, location: { hash: "#trace-reader" },
    document: { documentElement: { lang: "en" }, getElementById: (id: string) => nodes[id] },
    window: { addEventListener: (name: string, fn: () => void) => { if (name === "pagehide") leave = fn; } }
  });
  assert.equal((nodes["trace-reader"] as { open: boolean }).open, true);
  const utc = "2026-12-26T07:15:00+00:00";
  const report = { utc, model: "deepseek/deepseek-v4.1-flash:free", request_id: "123456789abcdef0", raw: "private" };
  const choose = (value: unknown, size = 512) => {
    input.files = [{ size, text: async () => JSON.stringify(value) }];
    return input.onchange();
  };
  await choose(report);
  assert.deepEqual(JSON.parse(code.textContent), { utc, request_id: report.request_id });
  clearResult.onclick();
  assert.ok(focused);
  assert.ok(result.hidden);
  assert.equal(code.textContent, "");
  const error = { code: "INSUFFICIENT_BALANCE", message: "private", free_model_trace: { utc, request_id: report.request_id, raw: "private" } };
  paste.value = JSON.stringify({ error }, null, 2);
  paste.oninput();
  assert.equal(paste.value, "");
  paste.oninput();
  assert.deepEqual(JSON.parse(code.textContent), { utc, request_id: report.request_id });
  const upstream = { code: "UPSTREAM", upstream_trace: error.free_model_trace, message: "private" };
  await choose({ error: upstream, run_id: "private" });
  assert.deepEqual(JSON.parse(code.textContent), { utc, request_id: report.request_id });
  await choose({ error: { ...upstream, upstream_trace: { utc } } });
  assert.deepEqual(JSON.parse(code.textContent), { utc });
  for (const invalid of [{ error: { ...upstream, code: "AUTH_FAILED" } }, { error: { ...upstream, upstream_trace: null } },
    { error: { ...error, upstream_trace: { utc } } }, { error: { ...error, code: "AUTH_FAILED" } }, { error, ...report }, { error: { ...error, free_model_trace: null } }]) {
    await choose(invalid);
    assert.ok(result.hidden);
    assert.equal(code.textContent, "");
  }
  for (const [time, id] of [["request_utc", "request_id"], ["requestUtc", "requestId"], ["RequestUTC", "RequestID"]] as const) {
    const fields = { [time]: utc.replace("+00:00", "Z"), [id]: report.request_id };
    await choose(fields);
    assert.deepEqual(JSON.parse(code.textContent), { utc, request_id: report.request_id });
    await choose({ [time]: fields[time] });
    assert.deepEqual(JSON.parse(code.textContent), { utc });
    await choose({ ...fields, body: "private" });
    assert.ok(result.hidden);
    assert.equal(code.textContent, "");
  }
  await choose({ ...report, request_id: "private" });
  assert.deepEqual(JSON.parse(code.textContent), { utc });
  for (const bad of [{ ...report, utc: "2026-02-30T01:00:00+00:00" }, { ...report, model: "other" }, null]) {
    await choose(bad);
    assert.ok(result.hidden);
    assert.equal(code.textContent, "");
  }
  await Promise.all([choose(report), choose(report, 65537)]);
  assert.ok(result.hidden);
  const pending = choose(report);
  paste.value = JSON.stringify({ ...report, request_id: "private" });
  paste.oninput();
  await pending;
  assert.equal(paste.value, "");
  assert.deepEqual(JSON.parse(code.textContent), { utc });
  for (const value of ["private", JSON.stringify({ ...report, raw: "文".repeat(22000) })]) {
    paste.value = value;
    paste.oninput();
    assert.ok(result.hidden);
    assert.equal(paste.value + code.textContent, "");
  }
  await choose(report);
  leave();
  assert.equal(code.textContent, "");
});

test("editing an exact paid ID replaces a free estimate while restoring a shared filter keeps its selection", async () => {
  const { readFile } = await import("node:fs/promises");
  const { runInNewContext } = await import("node:vm");
  const script = await readFile("docs/assets/text-cost.js", "utf8");
  let edit!: () => void;
  const field = { valueAsNumber: 100, validity: { valid: true }, addEventListener() {} };
  const models = { "a/b": { context: 200, tiers: [[0, 1, 1]] }, "a/b:free": { tiers: [[0, 0, 0]] } };
  const nodes = {
    "text-prices": { textContent: JSON.stringify({ generated_at: "2026-12-27", models,
      tools: { sandbase_a_b: "a/b", sandbase_a_b_free: "a/b:free" } }) },
    filter: { value: "", addEventListener(_: string, fn: () => void) { edit = fn; } },
    model: { ...field, value: "", options: [{}], add() {} }, input: field, output: field,
    "input-count": { textContent: "" }, "input-rate": { textContent: "" }, "output-cost": { textContent: "" },
    "variant-cost": { hidden: true, textContent: "" },
    "catalog-fallback": { hidden: true }, "catalog-search": { href: "" },
    share: field, language: { href: "https://example.org/" }, estimate: { textContent: "" }, eligibility: { hidden: false }
  };
  let address = "";
  const restore = (search: string, hash: string) => runInNewContext(script, {
    URLSearchParams, URL, Option: class {}, location: new URL("https://sandbaseai.github.io/cli/text-cost/" + search + hash),
    history: { replaceState(_: unknown, title: string, url: URL) { address = url.href; } },
    document: { documentElement: { lang: "en" }, getElementById: (id: keyof typeof nodes) => nodes[id] ?? {} }
  });
  restore("?model=a/b:free-old&input=100&output=100", "#filter=a%2Fb%3Afree");
  assert.equal(nodes.filter.value, "a/b:free");
  assert.equal(nodes.model.value, "");
  assert.equal(nodes.estimate.textContent, "");
  edit();
  assert.equal(nodes.model.value, "a/b:free");
  restore("?model=a/b:free", "#filter=a%2Fb");
  assert.equal(nodes.model.value, "a/b:free");
  assert.equal(nodes.estimate.textContent, "$0");
  assert.equal(nodes["variant-cost"].hidden, false);
  assert.ok(nodes["variant-cost"].textContent.includes("a/b would cost about $0.0002"));
  nodes.filter.value = "a/b";
  edit();
  assert.equal(nodes.model.value, "a/b");
  assert.equal(nodes["variant-cost"].hidden, true);
  assert.equal(nodes["variant-cost"].textContent, "");
  assert.equal(nodes.estimate.textContent, "$0.0002");
  assert.equal(nodes["input-count"].textContent, "Input · 100 tokens");
  assert.equal(nodes["input-rate"].textContent, "$1 per million tokens");
  assert.equal(nodes["output-cost"].textContent, "$0.0001");
  assert.equal(nodes.eligibility.hidden, true);
  nodes.filter.value = "https://www.sandbase.ai/models/a/b%3Afree#pricing";
  edit();
  assert.equal(nodes.model.value, "a/b:free");
  assert.equal(nodes.estimate.textContent, "$0");
  nodes.filter.value = "https://www.sandbase.ai/model/a/b";
  edit();
  assert.equal(nodes.model.value, "a/b");
  assert.equal(nodes.estimate.textContent, "$0.0002");
  for (const url of [
    "docs/models/a/b~3Afree.md", "catalog/models/a/b~3Afree.json",
    "./docs/models/a/b~3Afree.md", ".\\catalog\\models\\a/b~3Afree.json",
    "https://github.com/sandbaseai/sandbase/blob/main/docs/models/a/b~3Afree.md#call-it",
    "https://raw.githubusercontent.com/sandbaseai/sandbase/refs/heads/main/catalog/models/a/b%7E3Afree.json"
  ]) {
    nodes.filter.value = url;
    edit();
    assert.equal(nodes.model.value, "a/b:free");
    assert.equal(nodes.estimate.textContent, "$0");
  }
  nodes.filter.value = "https://github.com/other/sandbase/blob/main/docs/models/a/b.md";
  edit();
  assert.equal(nodes.model.value, "");
  nodes.filter.value = "https://www.sandbase.ai/apis/exa/search";
  edit();
  assert.equal(nodes["catalog-fallback"].hidden, false);
  assert.ok(nodes["catalog-search"].href.endsWith("#filters=q=exa%2Fsearch"));
  nodes.filter.value = "sandbase_exa_search";
  edit();
  assert.equal(nodes.model.value, "");
  assert.equal(nodes["catalog-fallback"].hidden, false);
  assert.ok(nodes["catalog-search"].href.endsWith("#filters=q=sandbase_exa_search"));
  nodes.filter.value = "https://www.sandbase.ai/models/a/b:f";
  edit();
  assert.equal(nodes.model.value, "");
  nodes.filter.value = "“a/b:free”";
  edit();
  assert.equal(nodes.model.value, "a/b:free");
  assert.equal(nodes.eligibility.hidden, false);
  const paste = (query: string) => {
    let handled = false;
    const field = nodes.filter as unknown as { onpaste(event: object): void };
    field.onpaste({ clipboardData: { getData: () => "https://sandbaseai.github.io/cli/zh/text-cost/?" + query },
      preventDefault() { handled = true; } });
    assert.ok(handled);
  };
  for (const [command, expected, accepted = true] of [
    ["https://sandbaseai.github.io/cli/zh/catalog/#filters=q=a%2Fb%3Afree", "a/b:free"],
    ["https://sandbaseai.github.io/cli/catalog/?input=100&output=50#filters=q=a%2Fb", "a/b"],
    ["https://sandbaseai.github.io/cli/catalog/#filters=q=a%2Fb%3Afree&free=1", "a/b"],
    ["https://sandbaseai.github.io/cli/catalog/?input=10#filters=q=a%2Fb%3Afree", "a/b"],
    ["https://sandbaseai.github.io/cli/catalog/#filters=q=sandbase_a_b_free", "a/b:free"],
    ["https://sandbaseai.github.io/cli/zh/catalog/?input=100&output=50#filters=q=sandbase_a_b", "a/b"],
    ["https://sandbaseai.github.io/cli/catalog/#filters=q=sandbase_a_b_f", "a/b"],
    ["sandbase_a_b_free", "a/b:free"],
    ["sandbase inspect sandbase_a_b", "a/b"],
    ["sandbase inspect sandbase_a_b_f", ""],
    ["sandbase inspect a/b", "a/b"],
    ['sandbase inspect --name "a/b:free" -j', "a/b:free"],
    ["sandbase.cmd inspect --client codex --json --name='a/b:free'", "a/b:free"],
    ["sandbase inspect \x60\r\n  -na/b:free", "a/b:free"],
    ["npx.cmd -y @sandbaseai/cli@latest inspect ^\n -n sandbase_a_b_free", "a/b:free"],
    ["npx --registry=https://registry.npmjs.org -y @sandbaseai/cli@latest inspect \\\n a/b:free", "a/b:free"],
    ["sandbase inspect --name 'a/b", "", false],
    ["npx -y @sandbaseai/cli@latest llm --model a/b:free", "a/b:free"],
    ["sandbase llm opencode --model a/b:free --dry-run", "a/b:free"],
    ["sandbase llm opencode --model a/b --dry-run --test", "", false],
    ["sandbase llm --model a/b --model c/d", "", false],
    ["sandbase inspect -na/b -n c/d", "", false],
    ["sandbase inspect a/b\nsandbase inspect c/d", "", false],
    ["sandbase inspect a/b --client codex", "a/b"],
    ["sandbase.cmd inspect --client=cursor a/b:free", "a/b:free"],
    ["npx.cmd -y @sandbaseai/cli@latest inspect sandbase_a_b --json --client minimax-code", "a/b"],
    ["sandbase inspect a/b --client codex --client cursor", "", false],
    ["sandbase inspect a/b --client cursor && echo private-value", "", false],
    ["python3 examples/python/import_catalog.py --show a/b --client cursor", "", false],
    ["npx.cmd -y @sandbaseai/cli@latest inspect a/b:free", "a/b:free"],
    ["py -3 examples/python/import_catalog.py --show a/b:free --field max_tokens --json", "a/b:free"],
    ["python3 examples/python/import_catalog.py --show sandbase_a_b --field limit", "a/b"],
    ["python3 examples/python/import_catalog.py --show a/b --field limit && echo private-value", "", false],
    ["py -3 examples/python/import_catalog.py --show a/b --json", "a/b"],
    ["python3 examples/python/import_catalog.py --show a/b:free --json", "a/b:free"],
    ["sandbase inspect a/b:f", ""],
    ["sandbase inspect a/b; echo private-value", "", false]
  ] as const) {
    let handled = false;
    (nodes.filter as unknown as { onpaste(event: object): void }).onpaste({
      clipboardData: { getData: () => command }, preventDefault() { handled = true; }
    });
    assert.equal(handled, accepted);
    if (handled) assert.equal(nodes.model.value, expected);
    if (expected) {
      assert.equal(new URL(address).searchParams.get("model"), expected);
    }
  }
  (nodes.filter as unknown as { onpaste(event: object): void }).onpaste({
    clipboardData: { getData: () => "sandbase inspect exa/search" }, preventDefault() {}
  });
  assert.equal(nodes.filter.value, "exa/search");
  assert.equal(nodes.model.value, "");
  assert.equal(nodes.estimate.textContent, "");
  assert.equal(nodes["catalog-fallback"].hidden, false);
  assert.ok(nodes["catalog-search"].href.endsWith("#filters=q=exa%2Fsearch"));
  nodes.filter.value = "a/b";
  edit();
  assert.equal(nodes["catalog-fallback"].hidden, true);
  const inspection = "https://sandbaseai.github.io/cli/zh/?model=a%2Fb&input=100&output=100#inspect";
  (nodes.filter as unknown as { onpaste(event: object): void }).onpaste({
    clipboardData: { getData: () => inspection }, preventDefault() {}
  });
  assert.equal(new URL(address).pathname, "/cli/text-cost/");
  assert.equal(new URL(address).searchParams.get("model"), "a/b");
  assert.equal(new URL(address).searchParams.get("output"), "100");
  paste("model=a%2Fb&input=100&output=100#filter=a%2F");
  assert.equal(nodes.model.value, "a/b");
  assert.equal(nodes.filter.value, "a/");
  assert.equal(nodes.estimate.textContent, "$0.0002");
  for (const tail of ["input=1", "input=1&input=2&output=3", "input=0&output=3", "input=1&output=2#filter=b%2Fa", "input=1&output=2#compare&filter="]) {
    paste("model=a%2Fb%3Afree&" + tail);
    assert.equal(nodes.model.value, "a/b");
  }
});

test("opening a client command keeps its runner without saving the query", async () => {
  const { runInNewContext } = await import("node:vm");
  const { readFile } = await import("node:fs/promises");
  const openGuide = { hidden: false, textContent: "" };
  let filter = () => {};
  const input = { value: "", addEventListener(name: string, fn: () => void) {
    if (name === "input") filter = fn;
  } };
  const prefs = new Map<string, string>();
  let open = () => {};
  const row = {
    href: "https://sandbaseai.github.io/cli/?client=chatgpt#connect", textContent: "ChatGPT",
    querySelector() {}, closest() {}, matches() { return true; },
    addEventListener(_: string, fn: (event: object) => void) {
      open = () => fn({ target: { closest: () => row } });
    }
  };
  const document = {
    documentElement: { lang: "en" },
    getElementById: (id: string) => id === "client-query" ? input : id === "client-open" ? openGuide : { nextElementSibling: {} },
    querySelector: () => ({ children: [], querySelector() {}, nextElementSibling: {} }),
    querySelectorAll: (s: string) => s === ".clients a" ? [row] : []
  };
  runInNewContext(await readFile("docs/assets/client-directory.js", "utf8"), {
    document, URL, window: { addEventListener() {} },
    sessionStorage: { setItem: prefs.set.bind(prefs), removeItem: prefs.delete.bind(prefs) }
  });
  for (const term of ["ChatGPT MCP", "ＭＣＰ for ChatGPT", "ChatGPT MCP 接入指南", "ChatGPT setup"]) {
    input.value = term;
    filter();
    assert.equal(openGuide.hidden, false, term);
  }
  for (const term of ["MCP", "ChatGPT --extra", "sandbase connect --client chatgpt MCP"]) {
    input.value = term;
    filter();
    assert.equal(openGuide.hidden, true, term);
  }
  for (const term of ["sandbase connect --client chatgpt --dry-run",
    "npx.cmd -y @sandbaseai/cli@latest connect --dry-run --client=chatgpt"]) {
    input.value = term;
    filter();
    assert.equal(openGuide.hidden, false, term);
    const url = new URL(row.href);
    assert.equal(url.hash, "#client-preview");
    assert.equal(openGuide.textContent, "Preview setup for ChatGPT");
    assert.equal(url.searchParams.get("runner"), term.startsWith("npx") ? "npx" : null);
    assert.equal(url.searchParams.get("shell"), term.startsWith("npx") ? "cmd" : null);
  }
  for (const term of ["sandbase connect --dry-run --client chatgpt --dry-run",
    "sandbase setup --client chatgpt --dry-run", "sandbase connect --client chatgpt --dry-run --extra"]) {
    input.value = term;
    filter();
    assert.equal(openGuide.hidden, true, term);
  }
  const setup = "https://sandbaseai.github.io/cli/zh/?client=chatgpt";
  input.value = setup + "&shell=cmd&ignored=private#connect";
  filter();
  assert.equal(openGuide.hidden, false);
  assert.equal(row.href, "https://sandbaseai.github.io/cli/?client=chatgpt&shell=cmd#connect");
  for (const term of [setup + "&client=chatgpt", setup.replace("github.io", "example.org"), setup + " extra"]) {
    input.value = term;
    filter();
    assert.equal(openGuide.hidden, true);
    assert.equal(new URL(row.href).searchParams.has("shell"), false);
  }
  input.value = "npx.cmd -y @sandbaseai/cli@latest connect --client chatgpt";
  filter();
  assert.equal(openGuide.hidden, false);
  assert.equal(openGuide.textContent, "Set up ChatGPT");
  const windowsUrl = new URL(row.href);
  assert.equal(windowsUrl.searchParams.get("shell"), "cmd");
  assert.equal(windowsUrl.searchParams.get("client"), "chatgpt");
  assert.equal(windowsUrl.hash, "#connect");
  assert.equal(windowsUrl.searchParams.get("runner"), "npx");
  assert.equal(prefs.size, 0);
  open();
  for (const query of ["ChatGPT", "sandbase connect --client cursor", "sandbase connect --client chatgpt --extra"]) {
    input.value = query;
    filter();
    assert.equal(openGuide.hidden, query !== "ChatGPT");
    assert.equal(new URL(row.href).searchParams.has("shell"), false);
    open();
    assert.deepEqual([...prefs], [["sandbase.inspect.npx", "1"]]);
  }
  row.href = windowsUrl.href;
  input.value = "sandbase.cmd connect --client chatgpt";
  filter();
  input.value = "sandbase connect --client chatgpt";
  filter();
  assert.equal(row.href, windowsUrl.href);
  open();
  assert.equal(prefs.size, 0);
});

test("model preview commands lead to the matching local provider guide", async () => {
  const { runInNewContext } = await import("node:vm");
  const { readFile } = await import("node:fs/promises");
  const script = await readFile("docs/assets/client-directory.js", "utf8");
  for (const [slug, agent] of guideProviders) {
    let filter = () => {};
    const input = { value: "", addEventListener(name: string, fn: () => void) {
      if (name === "input") filter = fn;
    } };
    const open = { hidden: false, textContent: "" };
    const href = "https://sandbaseai.github.io/cli/guides/" + slug + "/";
    const link = { href, textContent: slug === "claude-code" ? "Claude Code" : slug };
    const row = { querySelector: () => link, querySelectorAll: () => [link],
      matches: () => false, closest() {}, addEventListener() {} };
    const guides = { children: [row], querySelector: () => row, contains: () => true };
    const document = {
      documentElement: { lang: "en" },
      getElementById: (id: string) => id === "client-query" ? input : id === "client-open" ? open : { nextElementSibling: {} },
      querySelector: (s: string) => s === ".walkthroughs" ? guides : { nextElementSibling: {} },
      querySelectorAll: () => []
    };
    runInNewContext(script, { document, URL, window: { addEventListener() {} } });
    if (slug === "claude-code") {
      for (const label of ['"Claude Code"', "'claude code'", "Claude Code"]) {
        input.value = "npx.cmd -y @sandbaseai/cli@latest catalog --client " + label;
        filter();
        assert.equal(link.href, href + "?shell=cmd&runner=npx#client-preview");
      }
      for (const tail of ['catalog --client "Claude Code', 'catalog --client "Claude Code" --extra',
        "connect --client Claude Code", "catalog --client Claude"]) {
        input.value = "sandbase " + tail;
        filter();
        assert.equal(open.hidden, true, tail);
      }
    }
    const cmd = "npx.cmd -y @sandbaseai/cli@latest llm " + agent + " --dry-run";
    input.value = cmd;
    filter();
    assert.equal(link.href, href + "?shell=cmd&runner=npx#model-provider");
    assert.match(open.textContent, /Preview model setup/);
    input.value = href + "#model-provider";
    filter();
    assert.equal(link.href, input.value);
    input.value = cmd + " --test";
    filter();
    assert.equal(open.hidden, true);
    assert.equal(link.href, href);
  }
});

test("npm exec catalog hints work without a global CLI", () => {
  const previous = process.env.npm_command;
  try {
    process.env.npm_command = "exec";
    assert.equal(catalogRunner("exec", "win32"), "npx.cmd -y @sandbaseai/cli@latest");
    assert.equal(catalogRunner("exec", "linux"), "npx -y @sandbaseai/cli@latest");
    assert.ok(readableCatalog().includes(catalogRunner() + " catalog --client codex"));
    for (const action of ["connect", "doctor"]) {
      assert.ok(readableCatalog("codex").includes(catalogRunner() + " " + action + " --client codex"));
    }
    assert.ok(!readableCatalog("chatgpt").includes("doctor"));
    const link = () => new URL(readableCatalog("codex").trim().split("\n").at(-1)!);
    assert.equal(link().searchParams.get("runner"), "npx");
    assert.equal(link().searchParams.get("client"), "codex");
    assert.equal(link().hash, "#connect");
    assert.equal(link().searchParams.get("shell"), process.platform === "win32" ? "cmd" : null);
    process.env.npm_command = "run-script";
    assert.equal(link().searchParams.has("runner"), false);
    assert.ok(readableCatalog("codex").includes("  sandbase connect --client codex"));
  } finally {
    if (previous === undefined) delete process.env.npm_command;
    else process.env.npm_command = previous;
  }
});

test("agent installer keeps setup and rollback separate from installation", async () => {
  const { readFile } = await import("node:fs/promises");
  const guide = await readFile("llms-install.md", "utf8");
  const blocks = [...guide.matchAll(/```sh\n([\s\S]*?)\n```/g)].map(match => match[1]!);
  const index = await readFile("docs/llms.txt", "utf8");
  for (const [text, id] of [[guide, "codex"], [index, "minimax-code"]] as const) {
    const preview = text.indexOf("\nsandbase catalog --client " + id + "\n");
    const detection = text.indexOf("`sandbase connect --dry-run`");
    const setup = text.indexOf("\nsandbase connect --client " + id + "\n");
    assert.ok(preview >= 0 && preview < detection && detection < setup);
    assert.doesNotMatch(text, /^sandbase connect$/m);
  }
  for (const locale of ["", "zh/"]) assert.ok(index.includes("/cli/" + locale + "api-quota/#http-503"));
  assert.equal(blocks.filter(block => /^(brew|npm) install /m.test(block)).length, 2);
  for (const installer of ["brew install sandbaseai/tap/sandbaseai-cli", "npm install -g @sandbaseai/cli@latest"]) {
    assert.ok(blocks.includes(installer + " &&\nsandbase catalog --json"));
  }
  assert.ok(index.includes("npm install -g @sandbaseai/cli@latest &&\nsandbase --version &&\nsandbase catalog --json"));
  for (const action of ["connect", "doctor", "unregister"]) {
    const commands = blocks.filter(block => block.includes("sandbase " + action + " "));
    assert.deepEqual(commands, ["sandbase " + action + " --client codex"]);
  }
  assert.ok(clientCatalog.some(client => client.id === "codex"));
  for (const block of blocks) assert.doesNotMatch(block, /<client-id>/);
});

test("homepage footer switches locale through the same setup links as the header", async () => {
  const { readFile } = await import("node:fs/promises");
  for (const [path, href, lang] of [["", "zh/", "zh-CN"], ["zh/", "../", "en"]] as const) {
    const html = await readFile("docs/" + path + "index.html", "utf8");
    const locale = `href="${href}" lang="${lang}"`;
    for (const tag of ["header", "footer"]) {
      const section = html.split("<" + tag)[1]!.split("</" + tag + ">")[0]!;
      assert.ok(section.includes(locale), path + tag);
    }
  }
});

test("switching guide launchers clears completed and pending copy feedback", async () => {
  const { readFile } = await import("node:fs/promises");
  const { runInNewContext } = await import("node:vm");
  const toggle = { parentElement: {}, checked: false, onchange() {} };
  let visible = true;
  const version = {
    closest: (selector: string) => !visible && selector === "details:not([open])" ? {} : null,
    getClientRects: () => [{}],
    textContent: "sandbase --version", isConnected: true,
    replaceChildren(...parts: (string | { textContent: string })[]) {
      this.textContent = parts.map(part => typeof part === "string" ? part : part.textContent).join("");
    }
  };
  const install = {
    childNodes: [version], dataset: { copy: "Install" }, classList: { contains: () => true },
    querySelector: () => version, after() {}, replaceChildren() {}
  };
  const buttons: { textContent: string; onclick(): Promise<void> }[] = [];
  const alternate = { href: "https://example.org/zh/guides/codex/", lang: "zh-CN" };
  const setupLink = { href: "https://example.org/?client=codex#connect" };
  const unrelated = { href: "https://example.org/api-key/?client=codex" };
  const document = {
    documentElement: { lang: "en" },
    querySelector: (s: string) => s === "#guide-npx" ? toggle : s === "body.client-guide" ? {} : null,
    querySelectorAll: (s: string) => s === "a[data-model-link]" ? [alternate, setupLink, unrelated] : s === "[data-copy]" ? [install] : s === ".client-guide main code" ? [version] : [],
    createElement(tag: string) {
      const node = { getClientRects: () => [{}], textContent: "", async onclick() {}, setAttribute() {}, append() {}, after() {} };
      if (tag === "button") buttons.push(node);
      return node;
    }
  };
  const guideLocation = new URL("https://example.org/guides/codex/#verify");
  let write = async () => {};
  runInNewContext(await readFile("docs/assets/setup.js", "utf8"), {
    document, URL, URLSearchParams, location: guideLocation,
    history: { replaceState(_: unknown, title: string, url: URL) { guideLocation.href = url.href; } },
    window: { addEventListener() {} }, navigator: { clipboard: { writeText: () => write() } },
    setTimeout: () => 1, clearTimeout() {}
  });
  const check = buttons[1]!;
  const label = check.textContent;
  await check.onclick();
  assert.equal(check.textContent, "Copied");
  toggle.checked = true;
  toggle.onchange();
  assert.equal(check.textContent, label);
  assert.equal(version.textContent, "npx -y @sandbaseai/cli@latest --version");
  assert.equal(guideLocation.href, "https://example.org/guides/codex/?runner=npx#verify");
  assert.equal(alternate.href, "https://example.org/zh/guides/codex/?runner=npx");
  assert.equal(setupLink.href, "https://example.org/?client=codex&runner=npx#connect");
  assert.equal(unrelated.href, "https://example.org/api-key/?client=codex");
  let finish!: () => void;
  write = () => new Promise<void>(resolve => { finish = resolve; });
  const pending = check.onclick();
  toggle.checked = false;
  toggle.onchange();
  assert.equal(setupLink.href, "https://example.org/?client=codex#connect");
  toggle.checked = true;
  toggle.onchange();
  finish();
  await pending;
  assert.equal(check.textContent, label);
  let deny!: () => void;
  write = () => new Promise<void>((_, reject) => { deny = () => reject(new Error("denied")); });
  const hidden = check.onclick();
  visible = false;
  deny();
  await hidden;
  assert.equal(check.textContent, label);
});

test("catalog restores a preview only for a supported client in the same snapshot", async () => {
  const { readFile } = await import("node:fs/promises");
  const { runInNewContext } = await import("node:vm");
  const source = await readFile("docs/assets/catalog.js", "utf8");
  const helper = source.match(/function restoreAgentPreview\([^)]*\) \{[\s\S]*?\n  \}/)?.[0];
  assert.ok(helper);
  const changes: string[] = [];
  const picker = { value: "", options: [{ value: "opencode" }], onchange() { changes.push(this.value); } };
  const target = { querySelector: (selector: string) => selector === "select.agent-preview" ? picker : null };
  const restore = runInNewContext("(" + helper + ")", {});
  const position = { previewAgent: "opencode", snapshot: "today" };
  restore(target, position, "tomorrow");
  restore(target, { ...position, previewAgent: "unsupported" }, "today");
  restore(target, {}, "today");
  assert.equal(picker.value, "");
  restore(target, position, "today");
  assert.deepEqual(changes, ["opencode"]);
});
