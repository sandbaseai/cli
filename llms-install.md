# Install SandBase CLI

SandBase CLI is an open-source onboarding tool and local stdio MCP bridge. It
connects supported AI clients to the SandBase catalog of 8,500+ models and APIs without
requiring separate provider API keys.

## Requirements

- Node.js 20 or newer
- Access to a browser for one-time approval. On a headless host, open the printed link on a trusted device.
- A supported AI client for MCP setup, or a SandBase API key for standalone terminal use

## Verify before installing

This read-only command lists the targets in the current npm package. It does not open
a browser or change local configuration:

```sh
npx -y @sandbaseai/cli@latest catalog --json
```

## Install once

Choose either Homebrew or npm. Both commands below the installers list the clients supported by your installed version.

### Homebrew

The official tap supports macOS and Linux:

```sh
brew install sandbaseai/tap/sandbaseai-cli &&
sandbase catalog --json
```

The formula verifies the archive pinned by the tap. Check `brew info sandbaseai/tap/sandbaseai-cli` first because the tap can lag behind GitHub.

### npm

macOS / Linux · [Windows PowerShell](https://sandbaseai.github.io/cli/windows/?client=codex#install)

```sh
npm install -g @sandbaseai/cli@latest &&
sandbase catalog --json
```

If a mirror returns E404 for a `cli-*.tgz` file, check whether public npm access is permitted. If so, retry the version check with `npx --registry=https://registry.npmjs.org -y @sandbaseai/cli@latest --version`. Keep the configured registry unchanged. For immediate access, or if the download stalls or a global install fails with EACCES, follow the [verified user-directory installation steps for macOS and Linux](https://sandbaseai.github.io/cli/#resume).

## Connect a client

For [Rovo CLI](https://community.atlassian.com/forums/discussion/3315222/introducing-rovo-cli-beta), check that the installed catalog includes `rovo` before running `sandbase connect --client rovo`. SandBase checks `rovo --version` and uses the default personal paths `~/.rovo/mcp.json` (stdio) and `~/.rovo/skills/sandbase/`. It uses `HOME` or the OS home directory and does not follow a custom `mcpConfigPath`.

Select one client from the installed catalog. The examples below use Codex.
For another client, replace `codex` in every command with its ID. Preview the steps
without signing in or changing client settings (CLI v0.3.30+).

```sh
sandbase catalog --client codex
```

On older versions, use `sandbase catalog --json` to check whether the client is listed.

If the user asks which installed clients support automatic setup, use `sandbase connect --dry-run` (CLI v0.3.52+). It runs client detection commands and reports candidates and shared configuration conflicts. SandBase does not sign in, install Skills or write configuration during this preview. Keep `--dry-run` in place. Omitting it can configure multiple clients and install Skills before browser sign-in.

Only run the following command when the user wants to configure that client.

```sh
sandbase connect --client codex
```

For the pinned GitHub fallback, compare the downloaded archive with the SHA-256 published
on its [release page](https://github.com/sandbaseai/cli/releases/tag/v0.3.52).

Common client IDs include `codex`, `claude-code`, `cursor`, `gemini-cli`,
`windsurf`, and `opencode`. To configure every supported client detected on the
machine, omit the `--client` option.

The command opens the SandBase authorization page. The user must complete that
step personally. Never ask the user to paste a credential into chat. After
authorization, the CLI stores the credential locally with restricted file
permissions and adds only the SandBase-owned MCP entry.

## Verify

```sh
sandbase doctor --client codex
```

Restart the target client after a successful connection so it reloads its MCP
configuration. The client should then expose these SandBase tools:
`sandbase_discover`, `sandbase_inspect`, `sandbase_run`, `sandbase_run_get`,
`sandbase_runs`, `sandbase_account`, and `sandbase_run_cancel` (Agent Service runs only).

## Optional rollback

Run this only to disconnect the selected client. Skip it after successful setup.

```sh
sandbase unregister --client codex
```

This removes only the SandBase-owned configuration. It leaves unrelated and
user-managed MCP entries unchanged.

Source: https://github.com/sandbaseai/cli

## Use the terminal directly

`npx` does not install the executable, and every `npx -y @sandbaseai/cli@latest …` call first checks the npm registry, which adds seconds per command. After installing once as described above, use plain `sandbase` commands:

```sh
sandbase discover -q "Twitter posts" -t api
sandbase inspect sandbase_twitter_web_search_timeline
```

Without permission for a global install, use `npm install --prefix ~/.sandbase/cli @sandbaseai/cli@latest` and run `~/.sandbase/cli/node_modules/.bin/sandbase`.

These commands inspect the catalog without starting a run. Review current inputs and prices before executing work. Homebrew (`brew install sandbaseai/tap/sandbaseai-cli`) also installs a persistent `sandbase` command. Do not mix installation methods. After an upgrade, run `sandbase setup`, then `sandbase doctor --client codex` and restart your client.

For website, API and agent instructions, use [Quick Start](https://www.sandbase.ai/docs/getting-started/quickstart). SDKs and HTTP examples live in [sandbaseai/sandbase](https://github.com/sandbaseai/sandbase).

## Model provider setup

For a request to switch a coding agent's LLM provider, start with
`sandbase llm list --json` and an offline preview such as
`sandbase llm opencode --model deepseek/deepseek-v4.1-flash-1214 --default --dry-run`.
Use the workspace `SANDBASE_API_KEY` from the environment. Never request a key in chat.
Run `sandbase llm` for interactive selection. Review file paths and credential
storage before persisting changes. Use `sandbase llm <agent> --undo` to restore.
Only run `--test` with permission to make a billable model request.
