#!/usr/bin/env bash
set -euo pipefail
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
cd "$work"
get() { curl -fsSL --max-time 40 --retry 3 "$1"; }
echo "Checking GitHub release and archive"
tag=${1:-$(get https://api.github.com/repos/sandbaseai/cli/releases/latest | jq -er .tag_name)}
[[ $tag =~ ^v[0-9]+\.[0-9]+\.[0-9]+$ ]]
version=${tag#v}
url="https://github.com/sandbaseai/cli/releases/download/$tag/sandbaseai-cli-$version.tgz"
get "$url" > cli.tgz
hash=$(shasum -a 256 cli.tgz | cut -d' ' -f1)
echo "Checking npm latest against $version"
export npm_config_registry=https://registry.npmjs.org npm_config_cache="$work/cache"
actual=$(npm view @sandbaseai/cli@latest version)
if [[ "$actual" != "$version" ]]; then
  echo "GitHub release is $tag but npm latest is $actual" >&2
  exit 1
fi
integrity=$(npm view "@sandbaseai/cli@$version" dist.integrity)
if [[ "$integrity" != "sha512-$(openssl dgst -sha512 -binary cli.tgz | openssl base64 -A)" ]]; then
  echo "GitHub archive for $tag does not match npm SHA-512" >&2
  exit 1
fi
npx -y @sandbaseai/cli@latest --version | grep -Fx "$version"
npx -y @sandbaseai/cli@latest catalog --json > clients.json
jq -e 'any(.clients[]; .id == "minimax-code") and any(.clients[]; .id == "rovo" and .autoEligible)' clients.json
echo "Checking offline client previews from the published package"
npx -y @sandbaseai/cli@latest catalog > supported.txt
npx -y @sandbaseai/cli@latest catalog --client codex > preview.txt
grep -Fxq 'Preview setup for one ID: npx -y @sandbaseai/cli@latest catalog --client codex' supported.txt
grep -Fxq '  npx -y @sandbaseai/cli@latest connect --client codex' preview.txt
grep -Fxq '  npx -y @sandbaseai/cli@latest doctor --client codex' preview.txt
node --input-type=module <<'NODE'
import { readFileSync } from "node:fs";
const rows = readFileSync("supported.txt", "utf8").split("\n").map(line => line.trim().replace(/\s+/g, " "));
for (const {id, label} of JSON.parse(readFileSync("clients.json", "utf8")).clients) {
  if (!rows.includes(id + " " + label)) throw new Error("Missing client in readable catalog: " + id);
}
NODE
echo "Checking GitHub client count against the published catalog"
clients=$(jq -er '.clients | map(.id) | unique | length' clients.json)
listed=$(get https://api.github.com/repos/sandbaseai/cli |
  jq -r '[(.description // "") | capture("(?<count>[0-9]+) AI clients").count][0] // empty')
if [[ -n "$listed" && "$listed" != "$clients" ]]; then
  echo "GitHub describes $listed AI clients but npm $version lists $clients. Update the repository description." >&2
  exit 1
fi
echo "Checking MCP Registry"
get 'https://registry.modelcontextprotocol.io/v0.1/servers/io.github.sandbaseai%2Fcli/versions/latest' |
  jq -e --arg v "$version" '.server | .name == "io.github.sandbaseai/cli" and .version == $v and
    any(.packages[]; .registryType == "npm" and .identifier == "@sandbaseai/cli" and .version == $v)'
echo "Checking Homebrew URL and SHA-256"
get https://raw.githubusercontent.com/sandbaseai/homebrew-tap/main/Formula/sandbaseai-cli.rb > formula
grep -Fx "  url \"$url\"" formula
grep -Fx "  sha256 \"$hash\"" formula
echo "Checking both published recovery guides"
for path in en zh; do
  page=https://sandbaseai.github.io/cli/
  if [[ $path == zh ]]; then page+=zh/; fi
  get "$page?release=$version" > "$path.html"
  grep -Fq "$url" "$path.html" || { echo "$page is missing $url"; exit 1; }
  grep -Fq "$hash" "$path.html" || { echo "$page has a stale SHA-256"; exit 1; }
done
