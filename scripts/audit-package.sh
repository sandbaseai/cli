#!/usr/bin/env bash
set -euo pipefail

package_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
audit_dir="$(mktemp -d "${TMPDIR:-/tmp}/sandbase-cli-pack.XXXXXX")"
trap 'rm -rf "$audit_dir"' EXIT

cd "$package_root"

node <<'NODE'
const manifest = require('./package.json');
if (manifest.name !== '@sandbaseai/cli' || !/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(manifest.version ?? '')) {
  throw new Error('package identity must use the @sandbaseai/cli name and a valid SemVer version');
}
const server = require('./server.json');
const skill = require('./skills/sandbase/skill.json');
const skillVersion = require('node:fs').readFileSync('skills/sandbase/SKILL.md', 'utf8').match(/^version: (\S+)$/m)?.[1];
const registryPackage = server.packages.find(p => p.registryType === 'npm' && p.identifier === manifest.name);
for (const [source, version] of Object.entries({
  'server.json': server.version, 'MCP npm package': registryPackage?.version,
  'skill.json': skill.version, 'SKILL.md': skillVersion,
})) {
  if (version !== manifest.version) throw new Error(`${source} version ${version} must match package.json ${manifest.version}`);
}
if (Object.keys(manifest.bin ?? {}).length !== 1 || manifest.bin?.sandbase !== 'dist/cli.js') {
  throw new Error('package must expose only the sandbase bin at dist/cli.js');
}
for (const hook of ['preinstall', 'install', 'postinstall']) {
  if (manifest.scripts?.[hook]) {
    throw new Error(`forbidden npm lifecycle hook: ${hook}`);
  }
}
if (manifest.publishConfig?.access !== 'public' || manifest.publishConfig?.provenance !== true) {
  throw new Error('publishConfig must require public access and provenance');
}
NODE

pack_json="$(npm_config_cache="$audit_dir/npm-cache" npm pack --json --ignore-scripts --pack-destination "$audit_dir")"
tarball_name="$(node -e 'const input=JSON.parse(process.argv[1]); const manifest=require("./package.json"); const item=input[0]; const filename=`sandbaseai-cli-${manifest.version}.tgz`; if (input.length !== 1 || item.name !== manifest.name || item.version !== manifest.version || item.filename !== filename) process.exit(1); process.stdout.write(item.filename)' "$pack_json")"
tarball="$audit_dir/$tarball_name"

tar -tzf "$tarball" | LC_ALL=C sort > "$audit_dir/files.txt"

# Relative README links must also work after installation outside the checkout.
node --input-type=module - "$audit_dir/files.txt" <<'NODE'
import { readFileSync } from "node:fs";
import { posix } from "node:path";
const files = new Set(readFileSync(process.argv[2], "utf8").split("\n"));
for (const entry of files) {
  if (!/^package\/README(?:\.[a-zA-Z-]+)?\.md$/.test(entry)) continue;
  const readme = readFileSync(entry.slice("package/".length), "utf8");
  for (const [, url] of readme.matchAll(/(?:\]\(|href="|src=")([^)"\s]+)/g)) {
    if (/^(?:https?:|mailto:|#)/.test(url)) continue;
    const target = posix.join("package", url.split(/[?#]/)[0]);
    if (!files.has(target)) throw new Error(entry + " links to missing package file " + url);
  }
}
NODE

while IFS= read -r entry; do
  case "$entry" in
    package/package.json|package/README.md|package/README.de.md|package/README.es.md|package/README.fr.md|package/README.ja.md|package/README.ko.md|package/README.pt-BR.md|package/README.zh-CN.md|package/llms-install.md|package/LICENSE|package/assets/mcp-bridge.mjs|package/skills/sandbase/SKILL.md|package/skills/sandbase/skill.json|package/dist/*.js|package/dist/*.d.ts)
      ;;
    *)
      echo "Unexpected file in npm tarball: $entry" >&2
      exit 1
      ;;
  esac
done < "$audit_dir/files.txt"

for required in package/package.json package/README.md package/README.de.md package/README.es.md package/README.fr.md package/README.ja.md package/README.ko.md package/README.pt-BR.md package/README.zh-CN.md package/llms-install.md package/LICENSE package/assets/mcp-bridge.mjs package/skills/sandbase/SKILL.md package/skills/sandbase/skill.json package/dist/cli.js; do
  if ! grep -Fxq "$required" "$audit_dir/files.txt"; then
    echo "Required file missing from npm tarball: $required" >&2
    exit 1
  fi
done

if grep -Eiq '(^|/)(\.env($|\.)|test(s)?/|coverage/|src/|node_modules/)|\.(pem|key|p12|pfx|map)$' "$audit_dir/files.txt"; then
  echo "Forbidden path found in npm tarball" >&2
  exit 1
fi

mkdir "$audit_dir/unpacked"
tar -xzf "$tarball" -C "$audit_dir/unpacked"
node --input-type=module - "$audit_dir/unpacked/package" <<'NODE'
import { readFileSync } from "node:fs";
const root = process.argv[2];
const manifest = JSON.parse(readFileSync(root + "/package.json", "utf8"));
if (manifest.readmeFilename || manifest.readme || process.env.REQUIRE_NPM_README === "true") {
  const main = readFileSync(root + "/README.md", "utf8");
  if (!main.trim() || manifest.readmeFilename !== "README.md" || manifest.readme !== main) {
    throw new Error("Packaged npm metadata must match the main README.md");
  }
}
NODE
if grep -ERIl --binary-files=without-match \
  -e '-----BEGIN .*PRIVATE KEY-----' \
  -e 'npm_[A-Za-z0-9]\{20,\}' \
  -e 'gh[pousr]_[A-Za-z0-9]\{20,\}' \
  -e 'AKIA[0-9A-Z]\{16\}' \
  "$audit_dir/unpacked/package" > "$audit_dir/suspect-files.txt"; then
  echo "Credential-like content found in npm tarball:" >&2
  sed 's#^.*/package/#package/#' "$audit_dir/suspect-files.txt" >&2
  exit 1
fi

echo "npm package audit passed ($tarball_name)"
