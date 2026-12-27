import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { verify } from "./check-npm-artifact.mjs";

const version = "1.2.3";
const metadata = "https://registry.npmjs.org/@sandbaseai%2fcli/1.2.3";
const tarball = "https://registry.npmjs.org/@sandbaseai/cli/-/cli-1.2.3.tgz";
const integrity = "sha512-" + createHash("sha512").update("archive").digest("base64");
const pkg = { name: "@sandbaseai/cli", version, mcpName: "io.github.sandbaseai/cli", dist: { tarball, integrity } };

test("waits for both metadata and archive propagation", async () => {
  const statuses = [404, 200, 404, 200, 503, 200, 200];
  const urls = [];
  let retries = 0;
  await verify(version, {
    delay: async () => { retries++; },
    fetchImpl: async url => {
      urls.push(url);
      const status = statuses.shift();
      return new Response(url === metadata ? JSON.stringify(pkg) : "archive", { status });
    },
  });
  assert.equal(retries, 3);
  assert.deepEqual(urls, [metadata, metadata, tarball, metadata, tarball, metadata, tarball]);
});

test("stops after 30 attempts", async () => {
  const waits = [];
  let attempts = 0;
  await assert.rejects(verify(version, {
    delay: async ms => { waits.push(ms); },
    fetchImpl: async () => { attempts++; return new Response(null, { status: 404 }); },
  }), /HTTP 404/);
  assert.equal(attempts, 30);
  assert.deepEqual(waits, [...Array(12).fill(10000), ...Array(17).fill(30000)]);
});

test("rejects mismatched metadata before downloading", async () => {
  for (const change of [{ name: "other" }, { version: "1.2.4" }, { mcpName: "other" }, { dist: { tarball: "https://example.org" } }]) {
    await assert.rejects(verify(version, {
      fetchImpl: async url => Response.json(url === metadata ? { ...pkg, ...change } : {}),
      delay: assert.fail,
    }), /Unexpected npm/);
  }
});

test("fails immediately on corrupt bytes", async () => {
  await assert.rejects(verify(version, {
    fetchImpl: async url => url === metadata ? Response.json(pkg) : new Response("corrupt"),
    delay: assert.fail,
  }), /Integrity mismatch/);
});
