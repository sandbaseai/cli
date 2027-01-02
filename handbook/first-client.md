# Connect one AI client to SandBase MCP

[简体中文](first-client.zh-CN.md) · [Project home](../README.md)

Use Codex to inspect the required fields of Exa Search without running a web search. To browse without installing or signing in, open the [public snapshot](https://sandbaseai.github.io/cli/catalog/#filters=q=exa%2Fsearch).

## Preview Codex setup

Use Node.js 20 or later. The first npx invocation may download the CLI. The preview needs no API key and does not sign you in or change client settings.

```sh
node --version
npx -y @sandbaseai/cli@latest --version
npx -y @sandbaseai/cli@latest catalog --client codex
```

Copy the `connect` and `doctor` commands with the IDs shown in the preview. To preview another client, replace `codex` with a full name like `"Claude Code"` or omit `--client codex` to list all clients. If PowerShell blocks npm scripts, follow the [Windows guide](https://sandbaseai.github.io/cli/windows/) for npx.cmd.

### npm mirror E404

If a mirror returns `E404` for the CLI archive and your network permits public npm access, retry with these one-off registry settings.

```sh
npx --registry=https://registry.npmjs.org -y @sandbaseai/cli@latest --version
npx --registry=https://registry.npmjs.org -y @sandbaseai/cli@latest catalog --client codex
```

The preview omits `--registry` from the commands it prints. If you still need public npm, keep this option on each command. Use `npx.cmd` if PowerShell blocks scripts.

Run this only when ready to configure Codex. It writes client settings and may prompt for browser sign-in.

```sh
npx --registry=https://registry.npmjs.org -y @sandbaseai/cli@latest connect --client codex
```

After setup succeeds, restart Codex and check the connection.

```sh
npx --registry=https://registry.npmjs.org -y @sandbaseai/cli@latest doctor --client codex
```

No global install is required. If installation below hits the same mirror error, run `npm install -g --registry=https://registry.npmjs.org @sandbaseai/cli@latest`.

## Configure a single application

For Codex, Claude Code or Cursor, run the two npx commands from the preview in order to connect and check without a global install. For other clients, follow their preview instructions. Connecting writes client configuration and may ask you to approve a browser sign-in.

If you prefer the `sandbase` command, install it globally and use one row below.

```sh
npm install -g @sandbaseai/cli@latest
```

| Application | Connect | Check |
|---|---|---|
| [Codex](https://sandbaseai.github.io/cli/guides/codex/) | `sandbase connect --client codex` | `sandbase doctor --client codex` |
| [Claude Code](https://sandbaseai.github.io/cli/guides/claude-code/) | `sandbase connect --client claude-code` | `sandbase doctor --client claude-code` |
| [Cursor](https://sandbaseai.github.io/cli/guides/cursor/) | `sandbase connect --client cursor` | `sandbase doctor --client cursor` |

Keep `--client` to limit setup to that app. Omitting it selects automatic mode. The [client picker](https://sandbaseai.github.io/cli/#connect) covers manual imports and prompt-based setup for other apps.

## Verify in a new session

Restart the app or open a new session and send this request.

> Use only sandbase_inspect to check pricing and required fields for exa/search. Do not run a search or call sandbase_run.

Check the tool history for the inspection call. Expect a required string named `query`. If terminal checks succeed but the app cannot see the tool, verify that both use the same user profile and follow the relevant guide above. Keep credentials out of chat.

[Continue to pricing, quotas and errors](price-check.md)
