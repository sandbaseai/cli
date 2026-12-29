import { readFile } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";
import { pathToFileURL } from "node:url";

const latest = "https://api.github.com/repos/sandbaseai/cli/releases/latest";
const registry = "https://registry.npmjs.org/@sandbaseai%2fcli/latest";
const mcp = "https://registry.modelcontextprotocol.io/v0.1/servers/io.github.sandbaseai%2Fcli/versions/latest";
const brew = "https://raw.githubusercontent.com/sandbaseai/homebrew-tap/main/Formula/sandbaseai-cli.rb";
const site = "https://sandbaseai.github.io/cli/";

async function read(url) {
  const headers = { "Cache-Control": "no-cache" };
  if (url === latest && process.env.GH_TOKEN) headers.Authorization = "Bearer " + process.env.GH_TOKEN;
  const response = await fetch(url, { headers, redirect: "error", signal: AbortSignal.timeout(10000) });
  if (!response.ok) throw new Error("HTTP " + response.status);
  return response.text();
}

// Only poll public metadata. Run install and integrity checks once, after convergence.
export async function waitForRelease(version, { get = read, delay = sleep, attempts = 16 } = {}) {
  if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error("Expected a stable CLI version");
  const tag = "v" + version;
  const filename = "sandbaseai-cli-" + version + ".tgz";
  const archive = "https://github.com/sandbaseai/cli/releases/download/" + tag + "/" + filename;
  const checks = [
    ["GitHub Release", latest, text => {
      const release = JSON.parse(text);
      return release.tag_name === tag && release.assets?.some(asset =>
        asset.name === filename && asset.state === "uploaded" && asset.size > 0);
    }],
    ["npm latest", registry, text => JSON.parse(text).version === version],
    ["MCP Registry latest", mcp, text => {
      const { server } = JSON.parse(text);
      return server.name === "io.github.sandbaseai/cli" && server.version === version &&
        server.packages?.some(pkg => pkg.registryType === "npm" && pkg.identifier === "@sandbaseai/cli" && pkg.version === version);
    }],
    ["Homebrew", brew, text => text.includes(archive)],
    ["English installation guide", site + "?release=" + version, text => text.includes(archive)],
    ["Chinese installation guide", site + "zh/?release=" + version, text => text.includes(archive)],
  ];
  for (let attempt = 1; attempt <= attempts; attempt++) {
    const results = await Promise.all(checks.map(async ([name, url, matches]) => {
      try {
        return matches(await get(url)) ? null : name;
      } catch (error) {
        return name + " (" + error.message + ")";
      }
    }));
    const pending = results.filter(Boolean).join(", ");
    if (!pending) return tag;
    if (attempt === attempts) throw new Error("Still waiting for " + tag + " on " + pending);
    console.error("Waiting for " + tag + " on " + pending + " (" + attempt + "/" + attempts + ")");
    await delay(30000);
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const pkg = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8"));
  console.log(await waitForRelease(pkg.version));
}
