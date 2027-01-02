<h1 align="center">SandBase CLI and MCP server</h1>

<p align="center">
  <strong>Connect 27 AI clients with @sandbaseai/cli. Search 8,500+ models and APIs, inspect prices, and track runs from your terminal.</strong>
</p>
<p align="center">
  English | <a href="./README.zh-CN.md">中文</a> | <a href="./README.ja.md">日本語</a> | <a href="./README.ko.md">한국어</a> | <a href="./README.es.md">Español</a> | <a href="./README.fr.md">Français</a> | <a href="./README.de.md">Deutsch</a> | <a href="./README.pt-BR.md">Português</a>
</p>
<p align="center">
  <a href="https://github.com/sandbaseai/cli/releases/latest"><img alt="GitHub release" src="https://img.shields.io/github/v/release/sandbaseai/cli"></a>
  <a href="https://github.com/sandbaseai/cli/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/sandbaseai/cli/actions/workflows/ci.yml/badge.svg"></a>
  <a href="https://registry.modelcontextprotocol.io/v0.1/servers?search=io.github.sandbaseai%2Fcli"><img alt="Official MCP Registry" src="https://img.shields.io/badge/MCP%20Registry-listed-5a67d8"></a>
  <a href="https://tensorblock.co/mcp/servers/github-sandbaseai-cli-c4e113db"><img alt="Indexed on TensorBlock MCP Index" src="https://mcp-index.tensorblock.co/v1/servers/github-sandbaseai-cli-c4e113db/badge.svg"></a>
  <a href="https://github.com/sandbaseai/cli/blob/main/LICENSE"><img alt="License" src="https://img.shields.io/github/license/sandbaseai/cli"></a>
  <a href="https://github.com/sandbaseai/cli/stargazers"><img alt="GitHub stars" src="https://img.shields.io/github/stars/sandbaseai/cli?style=social"></a>
</p>

<p align="center">
  <a href="https://sandbaseai.github.io/cli/#install">Install CLI</a> ·
  <a href="https://sandbaseai.github.io/cli/guides/">Connect MCP tools</a> ·
  <a href="https://github.com/sandbaseai/cli#use-sandbase-as-your-agents-model-provider">Configure a model</a> ·
  <a href="https://sandbaseai.github.io/cli/catalog/">Search without sign-in</a>
</p>

<p align="center">
  <img src="https://raw.githubusercontent.com/sandbaseai/cli/main/.github/assets/sandbase-cli-hero.webp" alt="SandBase CLI connects AI clients to 8,500+ AI models and APIs" width="100%">
</p>

---

## Start here

[Connect one client](https://github.com/sandbaseai/cli/blob/main/handbook/first-client.md) · [Check pricing and troubleshoot](https://github.com/sandbaseai/cli/blob/main/handbook/price-check.md) · [Choose a media model](https://github.com/sandbaseai/sandbase/blob/main/docs/guides/media-selection.md) · [Build semantic search](https://github.com/sandbaseai/sandbase/blob/main/docs/guides/semantic-search.md)

Run `sandbase docs` (CLI v0.3.53+) to list installation, MCP, catalog and SDK links in your terminal without signing in or opening a browser. Use `--zh` for Chinese.

For MCP setup, run `sandbase help mcp` (CLI v0.3.54+) to preview client options and find the [client guides](https://sandbaseai.github.io/cli/guides/).

**Free access** · [Find a free DeepSeek model](https://sandbaseai.github.io/cli/free-models/) and keep the `:free` suffix in its ID. For data APIs, [check which endpoints share your organization’s free quota](https://sandbaseai.github.io/cli/api-quota/).

<details>
<summary>Explore the catalog without installing the CLI</summary>

[Search the catalog](https://sandbaseai.github.io/cli/catalog/) without a key. These examples make no model or data API calls.

- [Compare Qwen costs](https://sandbaseai.github.io/cli/text-cost/?model=alibaba%2Fqwen3.7-flash&input=32000&output=1000#compare&filter=qwen). Change the input from 32,000 to 31,999 tokens to check the estimate across a pricing tier.
- [Find models with vision and tool calling](https://sandbaseai.github.io/cli/catalog/#filters=q=vision+models+tool+calling&sort=input&limit=5). Review five matches by base input price and open **Code examples**.
- [Inspect Exa Search inputs](https://sandbaseai.github.io/cli/catalog/#filters=q=exa%2Fsearch). Expand **Input types and inspection commands**, then select **Load input types and limits** to see that `query` is a required string.

After signing in, run `sandbase inspect exa/search` to check live pricing without running a search. [CLI pricing guide](https://sandbaseai.github.io/cli/search/)

</details>

Local CLI and MCP setup requires **Node.js 20 or newer**. Check with `node --version`. Use CLI / MCP to connect your AI tools, or discover and call APIs directly from your terminal.

- **Client setup and troubleshooting** [Codex](https://sandbaseai.github.io/cli/guides/codex/) · [Claude Code](https://sandbaseai.github.io/cli/guides/claude-code/) · [Cursor](https://sandbaseai.github.io/cli/guides/cursor/) · [Gemini CLI](https://sandbaseai.github.io/cli/guides/gemini-cli/) · [MiniMax Code](https://sandbaseai.github.io/cli/guides/minimax-code/) · [Fix API key errors and HTTP 401](https://sandbaseai.github.io/cli/api-key/)
- **Website, API or agent setup**: [Quick Start](https://www.sandbase.ai/docs/getting-started/quickstart).
- **Python, TypeScript, Go and HTTP examples**: [SandBase SDK and catalog repository](https://github.com/sandbaseai/sandbase).
- **Reusable workflows and browser utilities**: [Skills](https://www.sandbase.ai/skills) · [Tools](https://www.sandbase.ai/tools).

Connect your AI assistant to SandBase models and data APIs through the [Model Context Protocol](https://modelcontextprotocol.io). Search, work with social data, and generate media using one SandBase connection, without separate provider accounts.

Building directly over HTTP instead of MCP? Start with the [SandBase API quickstart](https://www.sandbase.ai/docs/getting-started/quickstart)
or compare the unified [LLM, image, and video API](https://www.sandbase.ai/blog/unified-ai-api-llm-image-video-2026/)
with specialized model gateways.

## Setup

Paste this into your agent and let it do the rest:

```
set up https://www.sandbase.ai/SKILL.md
```

It reads the SandBase Skill, runs `connect` itself, and asks you to approve one browser sign-in.

**[View the Codex preview command](https://sandbaseai.github.io/cli/?client=codex&runner=npx#client-preview)** or run it below with Node.js 20+. The first run may download the CLI. It needs no global install and won’t sign you in or change your settings.

```sh
npx -y @sandbaseai/cli@latest catalog --client codex
```

<details>
<summary>Windows PowerShell · Preview Codex setup without a global install</summary>

```powershell
npx.cmd -y @sandbaseai/cli@latest catalog --client codex
```

If PowerShell blocks `npx.ps1`, use `npx.cmd`. [Check Node.js and installation permissions](https://sandbaseai.github.io/cli/windows/?client=codex#try)

</details>

For another client, replace `codex` with its full name, such as `"Claude Code"`. To connect, copy the command from the preview. It includes the required client ID. [Getting E404 from an npm mirror?](https://github.com/sandbaseai/cli/blob/main/handbook/first-client.md#npm-mirror-e404)

For a global install, use npm or Homebrew.

macOS / Linux · [Windows PowerShell](https://sandbaseai.github.io/cli/windows/?client=codex#install)

```sh
npm install -g @sandbaseai/cli@latest &&
sandbase --version
```

If a mirror returns `E404` for the CLI archive and your network permits public npm access, retry the installation with `npm install -g --registry=https://registry.npmjs.org @sandbaseai/cli@latest`. This leaves your registry settings unchanged. Run `sandbase --version` to verify the install.

Or install the official Homebrew formula on macOS or Linux:

```sh
brew install sandbaseai/tap/sandbaseai-cli &&
sandbase --version
```

Run `sandbase catalog` to list clients by setup method. With v0.3.30 or later, preview MiniMax Code setup without signing in or changing your configuration. For older versions or scripts, use `sandbase catalog --json`.

```sh
sandbase catalog --client minimax-code
```

**[Choose one client](https://sandbaseai.github.io/cli/#connect)** · Example for MiniMax Code

```sh
sandbase connect --client minimax-code
```

**Automatic setup** can configure multiple detected clients and install local Skills before browser sign-in. Use `--client` to target just one client.

With CLI v0.3.52+, run `sandbase connect --dry-run` first to see candidates. It runs client detection commands without signing in, installing Skills or writing SandBase configuration.

```sh
sandbase connect
```

Approve the browser sign-in. If no browser opens, use the printed link on a trusted device. Restart the client and start a new session to load the SandBase tools.

Homebrew can lag behind GitHub releases. Check `brew info sandbaseai/tap/sandbaseai-cli` before installing if you need MiniMax Code (v0.3.15+).

[Recover from a GitHub download timeout, npm E404 or permission error on macOS or Linux](https://sandbaseai.github.io/cli/#resume) · [Windows PowerShell installation and permission errors](https://sandbaseai.github.io/cli/windows/).

[Check an API price without running it](https://sandbaseai.github.io/cli/#inspect) or [browse the offline catalog without a key](https://github.com/sandbaseai/sandbase/blob/main/docs/guides/offline-catalog.md).

[Download and verify the CLI archive](https://sandbaseai.github.io/cli/#verify-archive) on macOS or Linux. The guide checks the SHA-256 digest before installation. To pin a different version, use the archive and `SHA256SUMS` from the [same GitHub release](https://github.com/sandbaseai/cli/releases). Run `sandbase --version` after installation.

<p align="center">
  <a href="https://static.sandbase.ai/blog/screenshots/sandbase-cli-mcp-bridge-25-ai-clients/catalog-audit-5eea5978a1ed.webp"><img src="https://static.sandbase.ai/blog/screenshots/sandbase-cli-mcp-bridge-25-ai-clients/catalog-audit-5eea5978a1ed.webp" alt="Read-only SandBase CLI catalog audit showing 26 client targets" width="49%"></a>
  <a href="https://static.sandbase.ai/blog/screenshots/sandbase-cli-mcp-bridge-25-ai-clients/doctor-readback-3c86ac73e463.webp"><img src="https://static.sandbase.ai/blog/screenshots/sandbase-cli-mcp-bridge-25-ai-clients/doctor-readback-3c86ac73e463.webp" alt="SandBase CLI doctor failing closed for an empty isolated profile" width="49%"></a>
</p>
<p align="center"><sub>A no-write catalog audit and a bounded doctor check against an empty isolated profile.</sub></p>

Homebrew users can run the same read-only check with `sandbase catalog --json`.

## What It Costs

| | Price |
|---|---|
| Data APIs — search, social, scraping, e-commerce, finance | 100 free calls/day per organization, then paid per call (price shown by `sandbase inspect`) |
| Discovery, inspection, run status, balance, file upload | **Free** |
| Models — LLM, image, video, audio | Per call, per million tokens, or based on inputs. See [audio and text cost examples](https://github.com/sandbaseai/cli/blob/main/handbook/price-check.md). |

When the service flags a listing as coming soon, `search` labels it and `inspect` omits run examples. In `inspect --json`, check for `status: "coming_soon"` before using `cli` or `example_arguments`.

Use `sandbase inspect <tool>` to check current pricing before a call.
Data APIs covered by the daily allowance also show `pricing.free_quota`. The 100
free calls are shared across eligible data APIs and reset at 00:00 UTC; after
that, calls are billed per call. `sandbase balance --json` shows today's remaining free
calls as `free_api_quota`. Prices can change, so trust the live response over
any example in this file.

Visit the [official SandBase CLI project page](https://sandbaseai.github.io/cli/) for a compact overview.
For a security-focused walkthrough of client detection, MCP tools, and rollback,
read the [25-client SandBase CLI setup guide](https://www.sandbase.ai/blog/sandbase-cli-mcp-bridge-25-ai-clients/).
AI agents and automated installers can use the concise
[`llms-install.md`](https://github.com/sandbaseai/cli/blob/main/llms-install.md) instructions.

## SandBase Open-Source Stack

- **[SandBase Harness](https://github.com/sandbaseai/sandbase-harness)** — self-hosted agent runtime with persistent sessions, sandbox isolation, approvals, audit, and replay.
- **[SandBase Agent Skills](https://github.com/sandbaseai/sandbase-skills)** — installable Skills for research, social intelligence, marketing, and business workflows.

Discover the authenticated remote bridge in the [official MCP Registry](https://registry.modelcontextprotocol.io/v0.1/servers?search=io.github.sandbaseai%2Fcli),
or find it through
[Chinese Independent Developer](https://github.com/1c7/chinese-independent-developer/blob/master/.github/pages/README-Programmer-Edition.md#sandbase---github),
[Awesome MCP](https://github.com/AlexMili/Awesome-MCP#ai-agents--memory),
[Glama](https://glama.ai/mcp/connectors/io.github.sandbaseai/cli),
[TensorBlock MCP Index](https://tensorblock.co/mcp/servers/github-sandbaseai-cli-c4e113db),
[MCPRepository](https://mcprepository.com/sandbaseai/cli),
[AIMCP](https://www.aimcp.info/en/g/522d366e-114b-4d90-9f1a-552b4b3a9c86),
[MCP Server Hub](https://mcpserver.dev/s/sandbase-cli_r2sjd4x),
[MCP Server Spot](https://www.mcpserverspot.com/servers/sandbase-cli), or the
[Awesome AI API Proxy](https://github.com/howardpen9/awesome-ai-api-proxy#global-gateways--aggregators).
External maintainers have merged SandBase into
[Awesome Agent Skills](https://github.com/junminhong/awesome-agent-skills) and
[Awesome MCP Server](https://github.com/AIAnytime/Awesome-MCP-Server).
The Hermes integration is independently listed in the
[Hermes Atlas](https://github.com/ksimback/hermes-ecosystem) ecosystem catalog and as beta in
[Awesome Hermes Agent](https://github.com/0xNyk/awesome-hermes-agent#integrations--bridges).
Install its
verified [`sandbase` Agent Skill from skills.sh](https://www.skills.sh/sandbaseai/cli/sandbase),
the [`sandbaseai/cli/sandbase` listing on SkillsCat](https://skills.cat/skills/sandbaseai/cli/sandbase),
the [`sandbaseai/cli/sandbase` listing on skills.re](https://skills.re/skills/sandbaseai/cli/sandbase),
the [93/100 verified SandBase listing on vSkill](https://verified-skill.com/skills/sandbaseai/cli/sandbase),
or the [security-audited SandBase listing on Skillstore](https://skillstore.io/skills/sandbaseai-sandbase).

---

## A Verifiable Agent Workflow

After connecting, ask your agent to follow the same inspectable sequence for
search, data APIs, language models, image generation, video generation, and
other catalog capabilities:

1. Use `sandbase_discover` to find candidates by task or capability.
2. Use `sandbase_inspect` to read the current input schema, pricing, and
   execution requirements.
3. Confirm the selected endpoint and parameters before calling `sandbase_run`.
   Data APIs include 100 free calls per organization per UTC day, then are
   billed per call like models; confirm the cost shown by `sandbase_inspect`
   before paid runs.
4. For asynchronous work, use `sandbase_run_get` with the returned `run_id`
   instead of creating a duplicate run.
5. Use `sandbase_runs` to review recent run status and recorded cost.
6. Use `sandbase_account` to check the current account balance.

For example, start with a non-billable discovery request:

> Find image models suitable for a square product illustration. Compare the
> required inputs and current pricing for the best two candidates. Do not run
> either model yet.

Discovery and inspection never cost anything, so an agent can always survey the
catalog before it spends.

After reviewing the live response, explicitly approve the endpoint and inputs
you want to run. Catalog entries, schemas, pricing, latency, and availability
can change, so use the tool response from the current session rather than a
static example.

See the [Claude Code](https://www.sandbase.ai/guides/mcp-claude) and [Codex](https://www.sandbase.ai/guides/mcp-codex)
setup guides. For a live
catalog example, read the [GitHub connector discover-and-inspect dogfooding note](https://github.com/sandbaseai/cli/discussions/57).

---

## What's Inside

| Category | Tools | What You Can Do |
|----------|-------|-----------------|
| **Web Search** | Google, Exa, Tavily, Scholar | Research anything in real-time |
| **Social Media** | Twitter/X, YouTube, Reddit, Instagram, TikTok, Xiaohongshu, Weibo, Bilibili | Monitor trends, pull posts, analyze content |
| **Scraping** | Firecrawl, Exa Content | Extract data from any public webpage |
| **AI Models** | GPT, Claude, Gemini, DeepSeek, Qwen, Llama | Run any model without managing keys |
| **Image Gen** | GPT Image, FLUX, Seedream, Ideogram | Create logos, illustrations, mockups |
| **Video Gen** | Kling, MiniMax, Runway, Luma | Generate short clips and animations |
| **Audio** | ElevenLabs, Whisper | Text-to-speech, transcription |
| **E-commerce** | Taobao, Amazon | Product research, price comparison |
| **Finance** | Stock data, company info | Market research and analysis |

---

## Supported Clients (27 Targets)

<!-- client-catalog -->
Choose a client to see its setup commands. Only the first group supports automatic detection.

- **CLI adapters (19)**  [Codex](https://sandbaseai.github.io/cli/?client=codex#connect) · [Claude Code](https://sandbaseai.github.io/cli/?client=claude-code#connect) · [Cursor](https://sandbaseai.github.io/cli/?client=cursor#connect) · [Windsurf](https://sandbaseai.github.io/cli/?client=windsurf#connect) · [Gemini CLI](https://sandbaseai.github.io/cli/?client=gemini-cli#connect) · [OpenCode](https://sandbaseai.github.io/cli/?client=opencode#connect) · [Hermes](https://sandbaseai.github.io/cli/?client=hermes#connect) · [OpenClaw](https://sandbaseai.github.io/cli/?client=openclaw#connect) · [Cursor CLI](https://sandbaseai.github.io/cli/?client=cursor-cli#connect) · [Warp](https://sandbaseai.github.io/cli/?client=warp#connect) · [Kimi CLI](https://sandbaseai.github.io/cli/?client=kimi-cli#connect) · [MiniMax Code](https://sandbaseai.github.io/cli/?client=minimax-code#connect) · [Rovo CLI](https://sandbaseai.github.io/cli/?client=rovo#connect) · [Qwen Code](https://sandbaseai.github.io/cli/?client=qwen-code#connect) · [Kiro IDE](https://sandbaseai.github.io/cli/?client=kiro#connect) · [Kiro CLI](https://sandbaseai.github.io/cli/?client=kiro-cli#connect) · [Amp](https://sandbaseai.github.io/cli/?client=amp#connect) · [Crush](https://sandbaseai.github.io/cli/?client=crush#connect) · [iFlow CLI (legacy)](https://sandbaseai.github.io/cli/?client=iflow-cli#connect) (Existing installations only)
- **Paste the generated prompt (5)**  [Antigravity](https://sandbaseai.github.io/cli/?client=antigravity#connect) · [Trae](https://sandbaseai.github.io/cli/?client=trae#connect) · [Qoder](https://sandbaseai.github.io/cli/?client=qoder#connect) · [WorkBuddy](https://sandbaseai.github.io/cli/?client=workbuddy#connect) · [Pi](https://sandbaseai.github.io/cli/?client=pi#connect)
- **Import the desktop configuration (2)**  [Claude Desktop](https://sandbaseai.github.io/cli/?client=claude-desktop#connect) · [Cowork](https://sandbaseai.github.io/cli/?client=cowork#connect)
- **Configure MCP in an eligible workspace (1)**  [ChatGPT](https://sandbaseai.github.io/cli/?client=chatgpt#connect)
<!-- /client-catalog -->

Preview the complete compatibility catalog without signing in or changing any files:

```sh
sandbase catalog --json
```

### OpenClaw quickstart

[OpenClaw setup and troubleshooting](https://sandbaseai.github.io/cli/guides/openclaw/)

Target OpenClaw directly, then ask the CLI to read back the managed MCP server
and SandBase Skill before you rely on them:

```sh
sandbase connect --client openclaw
sandbase doctor --client openclaw
```

After `doctor` reports the credential, MCP bridge, and Skill as configured,
restart OpenClaw and make a natural-language request that needs SandBase. If
OpenClaw already has a non-SandBase MCP server named `sandbase`, the installer
leaves it untouched instead of overwriting it. To remove the managed MCP entry
and local credential later:

```sh
sandbase unregister --client openclaw
```

OpenClaw currently exposes no supported Skill removal command, so `unregister`
reports that limitation and leaves the verified SandBase Skill installed.

### Hermes quickstart

[Hermes setup and troubleshooting](https://sandbaseai.github.io/cli/guides/hermes/)

SandBase can install both its managed Hermes Skill and local MCP entry in one
authorization transaction:

```sh
sandbase connect --client hermes
sandbase doctor --client hermes
```

`doctor` verifies the owned local credential, MCP entry, and Skill. Restart
Hermes to confirm native discovery in a fresh client session, then use the
SandBase Skill or MCP tools. A pre-existing, non-SandBase MCP entry named
`sandbase` is left untouched. To remove only the managed Hermes configuration,
Skill, and local credential while retaining the shared bridge for other clients:

```sh
sandbase unregister --client hermes
```

The integration is independently listed by
[Hermes Atlas](https://github.com/ksimback/hermes-ecosystem) and
[Awesome Hermes Agent](https://github.com/0xNyk/awesome-hermes-agent#integrations--bridges).

---

## How It Works

```
┌─────────────────┐         ┌───────────────┐         ┌────────────────────┐
│   Your Agent    │  MCP    │  Local Bridge │  HTTPS  │    SandBase API     │
│  (Cursor, etc.) │────────▶│  (on-demand)  │────────▶│ 8,500+ models/APIs │
│                 │◀────────│               │◀────────│                    │
└─────────────────┘         └───────────────┘         └────────────────────┘
```

1. Run `connect` → CLI opens browser auth → you approve
2. API key saved locally (file permissions `0600`)
3. MCP bridge configured for your client
4. Agent calls tools on-demand. No daemon. No background process.

---

## Install, upgrade and troubleshoot

If `sandbase` is missing after a one-off npx connection, [install the CLI](#setup). Once signed in, try these read-only commands.

```sh
sandbase search "web search" -t api
sandbase inspect sandbase_twitter_web_search_timeline
```

Discovery and inspection do not start billable work. Review the inputs and current price before using `sandbase run`. Upgrade through the same method you installed with: npm users can repeat the [npm install command](#setup); Homebrew users run `brew update`, then `brew upgrade sandbaseai/tap/sandbaseai-cli`. Avoid mixing both installation methods. [Still seeing an older version after upgrading?](https://sandbaseai.github.io/cli/#upgrade)

After upgrading, run `sandbase setup` and check your client (for Codex, use `sandbase doctor --client codex`), then restart your AI client or open a new session. Complete any requested sign-in in your browser. Without a local AI client, obtain an [API key](https://www.sandbase.ai/console/keys), supply it as `SANDBASE_API_KEY`, and use terminal commands directly. Keep the run ID for async work and resume with `sandbase runs get -r <run_id> -w` instead of submitting it again.

## Use SandBase as your agent's model provider

Set `SANDBASE_API_KEY` in your shell or secret manager using a [workspace key](https://www.sandbase.ai/console/keys). The MCP login from `sandbase connect` does not grant model API access. Run `sandbase llm` in a terminal, press Space to select one or more clients, then search models by ID and review each change. The public price snapshot shows input and output rates per million tokens where available. Model families narrow the list but do not guarantee tool support.

```sh
sandbase llm list --json
sandbase llm opencode --model deepseek/deepseek-v4.1-flash-1214 --default --dry-run
```

- **Preview** with `--dry-run` or discover with `list`. Both work offline. Detection checks executables, known installation directories and config files. A config or desktop app alone cannot launch a CLI.
- **Save** with `sandbase llm codex --model openai/gpt-5.4-mini --add` to keep the default where supported, or `--default` to switch it. Use `codex --profile sandbase` after adding a Codex profile. Repeat with another model to switch. Use `--undo` before changing a managed default to add-only. In scripts, supply the client ID, model, mode and `--yes`. No prompts are sent to models during setup.
- **Launch** with `--once` to use process options or a temporary home. Only launch trusted clients in trusted projects. Client activity can incur charges. Windows batch launchers need a native executable or WSL for this mode.
- **Optional billable test.** Specify one agent. For example, `sandbase llm codex --test` sends one streaming request using the saved model. This checks the API directly. Restart the actual client to verify its local configuration.
- **Restore** with `sandbase llm codex --undo` for Codex or replace `codex` with your agent ID. Files are written privately and the original configuration is backed up under `$SANDBASE_HOME/llm` (default `~/.sandbase/llm`). Treat backups as sensitive. Conflicts and manual edits to key-bearing files may require review. Restore before switching home directories or uninstalling.

| Protocol | Client IDs |
| --- | --- |
| Responses | `codex` |
| Anthropic Messages | `claude` |
| Gemini | `gemini`, `antigravity` |
| Chat Completions | `opencode`, `dsh`, `openclaw`, `hermes`, `kilo`, `qwen`, `crush`, `droid`, `cline`, `aider`, `miniagent`, `continue`, `goose` |

Keep the key available to the client. Persistent Aider, Cline, Mini-Agent and Gemini CLI configurations store the key in plaintext in a private file. Use `--once` to avoid persistent key storage. For Continue, configure the `SANDBASE_API_KEY` secret. Antigravity needs Gemini environment settings as shown by the CLI. JSON5 syntax outside JSONC is normalized on write. For manual examples see the [coding agents guide](https://www.sandbase.ai/docs/guides/coding-agents).

## Commands

### CLI Commands

Run one command at a time. Replace `codex` with your client ID from the catalog.

| Task | Command |
| --- | --- |
| List all supported clients | `sandbase catalog --json` |
| Authorize + configure | `sandbase connect --client codex` |
| Check local settings and connectivity to SandBase | `sandbase doctor --client codex` |
| After upgrading: refresh the local bridge + Skill, test connectivity | `sandbase setup` |
| Disconnect only if you want to remove the SandBase entry | `sandbase unregister --client codex` |

### Agent Commands (shell transport, same capabilities as the MCP tools)

Agents without MCP, or with a broken MCP session, use the same catalog from a shell. Credentials come from `connect` automatically (or `SANDBASE_API_KEY` / `sandbase keys add -k -`).

#### Search and inspect without starting a run

Seeing `AUTH_REQUIRED`? For live data, [connect a client](https://sandbaseai.github.io/cli/#connect) or [set an API key locally](https://sandbaseai.github.io/cli/api-key/#format). For a snapshot without signing in, paste `sandbase inspect -n exa/search -j` into the [web catalog](https://sandbaseai.github.io/cli/catalog/#query) or [search offline in Python](https://github.com/sandbaseai/sandbase/blob/main/docs/guides/offline-catalog.md).

```sh
sandbase discover -q "web search exa" -t api -l 3
sandbase inspect exa/search
```

Use `-t` to filter by `api`, `llm`, `multimodal`, `embedding` or `service`.

#### How many free data API calls are left today?

[Check API eligibility, remaining calls and reset time](https://sandbaseai.github.io/cli/api-quota/) · [Troubleshoot data API HTTP 503 errors](https://sandbaseai.github.io/cli/api-quota/#http-503)

Run `sandbase balance` to see remaining calls and reset time (v0.3.24 or later). [Browse APIs with a shared allowance](https://sandbaseai.github.io/cli/catalog/#filters=q=free+API).

Run `sandbase balance --json` and check `free_api_quota.remaining`. Eligible data APIs share this allowance across your organization. Free chat models have separate limits. In Bash or Zsh, use this filter to show just the remaining calls, daily limit and reset time.

```sh
sandbase balance --json | node -e '
const data = JSON.parse(require("node:fs").readFileSync(0, "utf8"))
const q = data.free_api_quota
if (q == null) {
  console.error(data.error?.code || "Quota unavailable")
  process.exit(1)
}
console.log({ remaining: q.remaining, daily_limit: q.daily_limit, resets_at: q.resets_at })
'
```

#### Start a run only after checking the price

This separate example searches social posts. Check `sandbase inspect sandbase_twitter_web_search_timeline` first. The following command may consume quota or credits.

```sh
sandbase run sandbase_twitter_web_search_timeline -i '{"keyword":"AI agents"}'
```

#### Recover after an interruption

If a request may have reached the server, check `sandbase runs list` before submitting again. Replace `RUN_ID` with the original ID. For Agent Service runs, also supply `--service SERVICE_ID`.

```sh
sandbase runs get -r RUN_ID -w -o result.json
```

For new asynchronous jobs, append `-w -o result.json` to wait and save the result. To upload an image, audio or video, use `sandbase upload ./photo.png` only if you intend to make the file available through a public URL.

`-j` prints JSON; errors are `{"error":{"code","message","hint"}}` with the next step in `hint`. Exit codes: `0` success or still running, `1` failure (including a failed run), `2` usage.

Sync tools (LLMs, most data APIs) return their result directly; async tools (image, video, audio jobs) return a run id — wait with `-w`, or fetch later with `sandbase runs get -r <run_id>`. If `api.sandbase.ai` is unreachable, the bridge keeps the SandBase tools visible with an actionable error instead of dropping the server.

### MCP Tools (available to your agent after connecting)

| Tool | Purpose |
|------|---------|
| `sandbase_discover` | Search all 8,500+ available AI models and APIs — free |
| `sandbase_inspect` | Get input schema, current price, and a ready-to-run template — free |
| `sandbase_run` | Execute a model or API endpoint — eligible data APIs: 100 free calls/day per organization, then paid per call; models: paid per call |
| `sandbase_run_get` | Poll status/result of an async run (video gen, etc.) — free |
| `sandbase_runs` | List your recent runs with their cost — free |
| `sandbase_account` | Check account balance and today's free data API calls (`free_api_quota`) — free |
| `sandbase_run_cancel` | Cancel an Agent Service run — free |

**Recommended workflow:**

```
discover → inspect → run
```

```
1. sandbase_discover(q: "twitter search")          → find current candidates
2. sandbase_inspect(name: discovered_name)          → get schema and pricing
3. sandbase_run(name: discovered_name, input: {...}) → run after confirmation
```

---

## Security

- **Browser authorization without pasting keys** — The `connect` flow uses PKCE; manual `keys add -k` places the key in shell history, so prefer `connect` or a securely supplied environment variable
- **Restricted file permissions** — Credentials stored with `0600`
- **Ownership-aware updates** — Existing JSONC comments and user-managed MCP entries are preserved
- **Exact rollback** — On failure or `unregister`, only configuration owned by SandBase is removed
- **Revoke anytime** — One click in the [SandBase Dashboard](https://www.sandbase.ai/console/keys)

---

## Get Started

[Install the CLI and choose a client](#setup) · **[Create an account →](https://sandbase.ai)** — every organization gets 100 free data API calls a day.

If SandBase saves you setup time, [star the repository](https://github.com/sandbaseai/cli) — it helps more agent users discover the project.

---

## Links

- [SandBase Platform](https://sandbase.ai)
- [Documentation](https://www.sandbase.ai/docs/)
- [CLI setup guide](https://www.sandbase.ai/docs/setup/)
- CLI deep dive: [English](https://www.sandbase.ai/blog/sandbase-cli-mcp-bridge-25-ai-clients/) · [中文](https://www.sandbase.ai/blog/zh-CN/sandbase-cli-mcp-bridge-25-ai-clients/)
- Client guides: [Claude Code](https://www.sandbase.ai/guides/mcp-claude) · [Codex](https://www.sandbase.ai/guides/mcp-codex) · [Cursor](https://www.sandbase.ai/guides/mcp-cursor)
- [npm Package](https://www.npmjs.com/package/@sandbaseai/cli)
- [Dashboard](https://www.sandbase.ai/console)

## Adding a client

[Request a client](https://github.com/sandbaseai/cli/issues/new?template=feature-request.yml) with a link to its MCP configuration docs, or [follow the adapter checklist](https://github.com/sandbaseai/cli/blob/main/CONTRIBUTING.md#adding-a-client) to contribute support. For model or API requests, use the [SandBase catalog](https://github.com/sandbaseai/sandbase/issues/new?template=capability-request.yml).

## Community

- [Ask a question or share what you built](https://github.com/sandbaseai/cli/discussions)
- [Report a reproducible bug](https://github.com/sandbaseai/cli/issues/new?template=bug-report.yml)
- [Propose an integration or improvement](https://github.com/sandbaseai/cli/issues/new?template=feature-request.yml)
- [Contribute to SandBase CLI](https://github.com/sandbaseai/cli/blob/main/CONTRIBUTING.md)

Community-curated listings:

- [AIMCP directory](https://www.aimcp.info/en/g/522d366e-114b-4d90-9f1a-552b4b3a9c86)
- [Awesome MCP](https://github.com/AlexMili/Awesome-MCP)
- [Awesome AI API Proxy](https://github.com/howardpen9/awesome-ai-api-proxy)
- [Awesome Gemini CLI](https://github.com/Piebald-AI/awesome-gemini-cli)
- [Hermes Atlas](https://github.com/ksimback/hermes-ecosystem)
- [Awesome Hermes Agent](https://github.com/0xNyk/awesome-hermes-agent)
- [Awesome AI Tools](https://github.com/QAInsights/awesome-ai-tools)
- [Awesome MCP Server](https://github.com/AIAnytime/Awesome-MCP-Server)
- [Awesome Agent Cortex](https://github.com/0xNyk/awesome-agent-cortex)
- [Awesome AI Agent Tools](https://github.com/michielhdoteth/awesome-ai-agent-tools)

## Community and roadmap

Thanks to [ofri-peretz](https://github.com/sandbaseai/cli/pull/85) for fixing sign-in on hosts without a browser launcher and [SaladDay](https://github.com/sandbaseai/cli/pull/86) for adding MiniMax Code.

Our next priorities are clearer first-run diagnostics and consistent releases across npm, MCP Registry and Homebrew. [Follow the project](https://github.com/sandbaseai/cli) or [report a client compatibility issue](https://github.com/sandbaseai/cli/issues/new).

## License

Apache-2.0
