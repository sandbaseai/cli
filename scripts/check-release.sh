#!/usr/bin/env bash
set -euo pipefail
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
cd "$work"
get() { curl -fsSL --max-time 40 --retry 3 --retry-all-errors --retry-max-time 60 "$1"; }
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
get https://raw.githubusercontent.com/sandbaseai/homebrew-tap/main/Formula/sandbaseai-cli.rb > formula || {
  status=$?
  # Only retry transport failures via the public Contents API. A missing
  # formula or an unexpected version or digest must still fail the check.
  case "$status" in
    6|7|18|28|35|52|55|56)
      echo "Retrying Homebrew formula via the GitHub Contents API" >&2
      curl -fsSL --max-time 40 --retry 2 -H 'Accept: application/vnd.github.raw+json' \
        'https://api.github.com/repos/sandbaseai/homebrew-tap/contents/Formula/sandbaseai-cli.rb?ref=main' > formula
      ;;
    *) exit "$status" ;;
  esac
}
grep -Fx "  url \"$url\"" formula
grep -Fx "  sha256 \"$hash\"" formula
echo "Checking npm homepage and packaged README"
site=https://sandbaseai.github.io/cli/
homepage=$(npm view "@sandbaseai/cli@$version" homepage)
[[ $homepage == "$site" ]] || { echo "Unexpected npm homepage: $homepage" >&2; exit 1; }
tar -xOf cli.tgz package/README.md > README.md
tar -xOf cli.tgz package/package.json | jq -e --rawfile doc README.md '
  .readmeFilename == "README.md" and .readme == $doc and ($doc | length > 0)
' || { echo "Missing or inconsistent README in $tag" >&2; exit 1; }

echo "Checking published documentation links and recovery guides"
for path in en zh; do
  page=$site
  if [[ $path == zh ]]; then
    page+=zh/
    npx -y @sandbaseai/cli@latest docs --zh > links.txt
  else
    npx -y @sandbaseai/cli@latest docs > links.txt
  fi
  for section in '#install' windows/ guides/ catalog/ sdk-offline/; do
    target=$page$section
    awk -v target="$target" '$NF == target { found=1 } END { exit !found }' links.txt ||
      { echo "Missing CLI docs link: $target" >&2; exit 1; }
    canonical=${target%%#*}
    get "$canonical?release=$version" > guide.html
    grep -Fq "rel=\"canonical\" href=\"$canonical\"" guide.html ||
      { echo "Unexpected canonical URL for $target" >&2; exit 1; }
    if [[ $section == '#install' ]]; then
      grep -Fq 'id="install"' guide.html || { echo "Missing $target" >&2; exit 1; }
      cp guide.html "$path.html"
    fi
  done
  grep -Fq "$url" "$path.html" || { echo "$page is missing $url"; exit 1; }
  grep -Fq "$hash" "$path.html" || { echo "$page has a stale SHA-256"; exit 1; }
done
