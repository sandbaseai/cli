# Install SandBase CLI

SandBase CLI is an open-source onboarding tool and local stdio MCP bridge. It
connects supported AI clients to the SandBase catalog of 3,900+ models and APIs without
requiring separate provider API keys.

## Requirements

- Node.js 20 or newer
- Access to a browser for one-time approval. On a headless host, open the printed link on a trusted device.
- A supported AI client for MCP setup, or a SandBase API key for standalone terminal use

## Verify before installing

This read-only command lists the targets in the current npm package. GitHub v0.3.17 includes MiniMax Code as the 26th target. It does not open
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

If the download stalls or a global install fails with EACCES, follow the [verified user-directory installation steps for macOS and Linux](https://sandbaseai.github.io/cli/#resume).

## Connect a client

For all 26 targets, including `minimax-code`, install the GitHub release below instead of using Homebrew. Replace `<client-id>` with one ID from that list.

```sh
npm install -g https://github.com/sandbaseai/cli/releases/download/v0.3.17/sandbaseai-cli-0.3.17.tgz
sandbase catalog --json
sandbase connect --client <client-id>
```

For an offline integrity check, compare the tarball against the SHA-256 published
on its [release page](https://github.com/sandbaseai/cli/releases/tag/v0.3.17).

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
npm install -g https://github.com/sandbaseai/cli/releases/download/v0.3.17/sandbaseai-cli-0.3.17.tgz
sandbase discover -q "Twitter posts" -t api
sandbase inspect sandbase_twitter_web_search_timeline
```

Without permission for a global install, use `npm install --prefix ~/.sandbase/cli https://github.com/sandbaseai/cli/releases/download/v0.3.17/sandbaseai-cli-0.3.17.tgz` and run `~/.sandbase/cli/node_modules/.bin/sandbase`.

These commands inspect the catalog without starting a run. Review current inputs and prices before executing work. Homebrew (`brew install sandbaseai/tap/sandbaseai-cli`) also installs a persistent `sandbase` command. Do not mix installation methods. After an upgrade, run `sandbase setup`, then `sandbase doctor --client <client-id>` and restart your client.

For website, API and agent instructions, use [Quick Start](https://www.sandbase.ai/docs/getting-started/quickstart). SDKs and HTTP examples live in [sandbaseai/sandbase](https://github.com/sandbaseai/sandbase).
