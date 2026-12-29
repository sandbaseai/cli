import assert from "node:assert/strict";
import test from "node:test";
import { waitForRelease } from "./wait-release.mjs";

function snapshot(url, version = "0.3.20") {
  if (url.includes("api.github.com")) return JSON.stringify({
    tag_name: "v" + version,
    assets: [{ name: "sandbaseai-cli-" + version + ".tgz", state: "uploaded", size: 1024 }]
  });
  if (url.includes("modelcontextprotocol.io")) return JSON.stringify({
    server: { name: "io.github.sandbaseai/cli", version, packages: [{ registryType: "npm", identifier: "@sandbaseai/cli", version }] }
  });
  if (url.includes("npmjs.org")) return JSON.stringify({ version });
  return "https://github.com/sandbaseai/cli/releases/download/v" + version + "/sandbaseai-cli-" + version + ".tgz";
}

test("a previous synchronized version cannot satisfy the new release check", async () => {
  let retries = 0;
  const tag = await waitForRelease("0.3.20", {
    get: async url => {
      if (!retries) return snapshot(url, "0.3.19");
      if (retries === 1 && url.includes("github.io")) return snapshot(url, "0.3.19");
      if (retries === 2 && url.includes("homebrew-tap")) throw new Error("timeout");
      return snapshot(url);
    },
    delay: async ms => { assert.equal(ms, 30000); retries++; },
  });
  assert.equal(retries, 3);
  assert.equal(tag, "v0.3.20");
});

test("persistent channel drift fails and identifies each lagging source", async () => {
  let retries = 0;
  await assert.rejects(waitForRelease("0.3.20", {
    get: async url => /npmjs|\/zh\//.test(url) ? snapshot(url, "0.3.19") : snapshot(url),
    attempts: 2, delay: async () => { retries++; },
  }), /v0.3.20 on npm latest, Chinese installation guide/);
  assert.equal(retries, 1);
});

test("a synchronized release proceeds immediately and invalid tags never reach the network", async () => {
  const options = { get: snapshot, delay: assert.fail };
  assert.equal(await waitForRelease("0.3.20", options), "v0.3.20");
  await assert.rejects(waitForRelease("latest", { get: assert.fail }), /stable CLI version/);
});


test("MCP server with an outdated npm reference fails the check", async () => {
  await assert.rejects(waitForRelease("0.3.20", {
    attempts: 1,
    get: url => url.includes("modelcontextprotocol.io") ? snapshot(url, "0.3.19").replace("0.3.19", "0.3.20") : snapshot(url),
  }), /MCP Registry latest/);
});

test("a published tag must have its matching nonempty archive before installation", async () => {
  const states = [[], [{ state: "starter", size: 100 }], [{ state: "uploaded", size: 0 }],
    [{ state: "uploaded", size: 100, name: "sandbaseai-cli-0.3.19.tgz" }]];
  let retries = 0;
  const tag = await waitForRelease("0.3.20", {
    get: url => {
      if (!url.includes("api.github.com") || retries === states.length) return snapshot(url);
      const assets = states[retries].map(asset => ({ name: "sandbaseai-cli-0.3.20.tgz", ...asset }));
      return JSON.stringify({ tag_name: "v0.3.20", assets });
    },
    delay: async () => { retries++; },
    attempts: states.length + 1,
  });
  assert.equal(retries, states.length);
  assert.equal(tag, "v0.3.20");
});
