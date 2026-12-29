# Install SandBase CLI

SandBase CLI is an open-source onboarding tool and local stdio MCP bridge. It
connects supported AI clients to the SandBase catalog of 5,200+ models and APIs without
requiring separate provider API keys.

## Requirements

- Node.js 20 or newer
- Access to a browser for one-time approval. On a headless host, open the printed link on a trusted device.
- A supported AI client for MCP setup, or a SandBase API key for standalone terminal use

## Verify before installing

This read-only command lists the targets in the current npm package. GitHub v0.3.18 includes MiniMax Code as the 26th target. It does not open
a browser or change local configuration:

```sh
npx -y @sandbaseai/cli@latest catalog --json
```

## Install with Homebrew

The official tap supports macOS and Linux:

```sh
brew install sandbaseai/tap/sandbaseai-cli
sandbase catalog --json
sandbase connect --client <client-id>
```

The formula verifies the archive pinned by the tap. Check `brew info sandbaseai/tap/sandbaseai-cli` first because the tap can lag behind GitHub.

If a mirror returns E404 for a `cli-*.tgz` file, check whether public npm access is permitted. If so, retry the version check with `npx --registry=https://registry.npmjs.org -y @sandbaseai/cli@latest --version`. Keep the configured registry unchanged. For immediate access, or if the download stalls or a global install fails with EACCES, follow the [verified user-directory installation steps for macOS and Linux](https://sandbaseai.github.io/cli/#resume).

## Connect a client

For [Rovo CLI](https://community.atlassian.com/forums/discussion/3315222/introducing-rovo-cli-beta), check that the installed catalog includes `rovo` before running `sandbase connect --client rovo`. SandBase checks `rovo --version` and uses the default personal paths `~/.rovo/mcp.json` (stdio) and `~/.rovo/skills/sandbase/`. It uses `HOME` or the OS home directory and does not follow a custom `mcpConfigPath`.

For all 27 targets, including `rovo`, use npm or the Homebrew formula above. Choose one installation method. Replace `<client-id>` with one ID from that list.

```sh
npm install -g @sandbaseai/cli@latest
sandbase catalog --json
sandbase connect --client <client-id>
```

For the pinned GitHub fallback, compare the downloaded archive with the SHA-256 published
on its [release page](https://github.com/sandbaseai/cli/releases/tag/v0.3.39).

Common client IDs include `codex`, `claude-code`, `cursor`, `gemini-cli`,
`windsurf`, and `opencode`. To configure every supported client detected on the
machine, omit `--client <client-id>`.

The command opens the SandBase authorization page. The user must complete that
step personally. Never ask the user to paste a credential into chat. After
authorization, the CLI stores the credential locally with restricted file
permissions and adds only the SandBase-owned MCP entry.

## Verify

```sh
sandbase doctor --client <client-id>
```

Restart the target client after a successful connection so it reloads its MCP
configuration. The client should then expose these SandBase tools:
`sandbase_discover`, `sandbase_inspect`, `sandbase_run`, `sandbase_run_get`,
`sandbase_runs`, `sandbase_account`, and `sandbase_run_cancel` (Agent Service runs only).

## Remove the managed entry

```sh
sandbase unregister --client <client-id>
```

This removes only the SandBase-owned configuration. It leaves unrelated and
user-managed MCP entries unchanged.

Source: https://github.com/sandbaseai/cli

## Use the terminal directly

`npx` does not install the executable, and every `npx -y @sandbaseai/cli@latest …` call first checks the npm registry, which adds seconds per command. Install it once, then use plain `sandbase` commands:

```sh
npm install -g @sandbaseai/cli@latest
sandbase discover -q "Twitter posts" -t api
sandbase inspect sandbase_twitter_web_search_timeline
```

Without permission for a global install, use `npm install --prefix ~/.sandbase/cli @sandbaseai/cli@latest` and run `~/.sandbase/cli/node_modules/.bin/sandbase`.

These commands inspect the catalog without starting a run. Review current inputs and prices before executing work. Homebrew (`brew install sandbaseai/tap/sandbaseai-cli`) also installs a persistent `sandbase` command. Do not mix installation methods. After an upgrade, run `sandbase setup`, then `sandbase doctor --client <client-id>` and restart your client.

For website, API and agent instructions, use [Quick Start](https://www.sandbase.ai/docs/getting-started/quickstart). SDKs and HTTP examples live in [sandbaseai/sandbase](https://github.com/sandbaseai/sandbase).
