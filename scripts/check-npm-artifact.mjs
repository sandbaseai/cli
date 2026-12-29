import { createHash } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import { pathToFileURL } from "node:url";

class TemporaryFailure extends Error {}

async function read(fetchImpl, url, format) {
  let response;
  try {
    response = await fetchImpl(url, { signal: AbortSignal.timeout(15000), redirect: "error" });
    if (response.ok) return await response[format]();
  } catch (error) {
    throw new TemporaryFailure(url + ": " + error.message);
  }
  const Failure = [404, 408, 429].includes(response.status) || response.status >= 500
    ? TemporaryFailure : Error;
  throw new Failure(url + ": HTTP " + response.status);
}

export async function verify(version, { fetchImpl = fetch, delay = sleep, commit } = {}) {
  if (!/^\d+\.\d+\.\d+([+-][0-9A-Za-z.-]+)?$/.test(version)) throw new Error("Invalid version");
  const registry = "https://registry.npmjs.org/@sandbaseai";
  const archive = registry + "/cli/-/cli-" + version + ".tgz";
  for (let attempt = 1; ; attempt++) {
    try {
      const pkg = await read(fetchImpl, registry + "%2fcli/" + version, "json");
      if (pkg.name !== "@sandbaseai/cli" || pkg.version !== version || (commit && pkg.gitHead !== commit) ||
          pkg.mcpName !== "io.github.sandbaseai/cli" || pkg.dist?.tarball !== archive) {
        throw new Error("Unexpected npm package, version, commit, mcpName or tarball for " + version);
      }
      const bytes = await read(fetchImpl, archive, "arrayBuffer");
      const sri = "sha512-" + createHash("sha512").update(new Uint8Array(bytes)).digest("base64");
      if (sri !== pkg.dist.integrity) throw new Error("Integrity mismatch for " + archive);
      return;
    } catch (error) {
      if (!(error instanceof TemporaryFailure) || attempt >= 30) throw error;
      // Metadata and the tarball can reach the registry several minutes apart.
      const seconds = attempt <= 12 ? 10 : 30;
      console.warn(error.message + " (attempt " + attempt + "/30), retrying in " + seconds + "s");
      await delay(seconds * 1000);
    }
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  await verify(process.argv[2], { commit: process.argv[3] });
  console.log("Verified npm package metadata and SHA-512 for @sandbaseai/cli@" + process.argv[2]);
}
