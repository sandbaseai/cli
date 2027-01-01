# Check API prices and shared quota before a call

[简体中文](price-check.zh-CN.md) · [Project home](../README.md)

Just checking the required fields? Open the [Exa Search catalog snapshot](https://sandbaseai.github.io/cli/catalog/#filters=q=exa%2Fsearch) without installing or signing in. Snapshot prices can change.

Use Node.js 20 or later. The first npx command may download the CLI. If PowerShell blocks scripts, use `npx.cmd`. If you [installed the CLI globally](https://sandbaseai.github.io/cli/#install), replace `npx -y @sandbaseai/cli@latest` with `sandbase`.

If you’re signed in, skip to the commands. Otherwise, choose one option.

- **Terminal only** — Set `SANDBASE_API_KEY` in [Bash or Zsh](https://sandbaseai.github.io/cli/api-key/?model=exa%2Fsearch#shell) or [PowerShell](https://sandbaseai.github.io/cli/api-key/?model=exa%2Fsearch#powershell). No MCP client is required.
- **Using an AI assistant** — [Connect one client through the browser](first-client.md).

To use a specific client’s sign-in, append `--client codex` to each CLI command, replacing `codex` with your client ID. A nonempty `SANDBASE_API_KEY` still takes precedence. These checks do not run a web search.

## Find a stable ID

```sh
npx -y @sandbaseai/cli@latest search "web search" --vendor exa -t api -l 3
npx -y @sandbaseai/cli@latest inspect exa/search --json
npx -y @sandbaseai/cli@latest balance --json
```

Skip discovery if you know the full ID. Inspection describes one API. Balance reports the current organization’s allowance. Save the exact ID for future use because search rankings can change.

| Field | Decision |
|---|---|
| `inputSchema.required` | Exa Search needs `query`. Inspection needs no search text. |
| `pricing.base_price` | Check the billing unit before comparing prices. Per-call rates and token prices use different units. |
| `pricing.free_quota` | Check eligibility for the shared allowance. Budget at list price if the flag is absent. |
| `free_api_quota.remaining` | This is an organization-wide balance. Other members may use it too. |

At a hypothetical rate of USD 0.01 per call, 200 calls would cost USD 2 at list price. For token pricing, use the [text cost calculator](https://sandbaseai.github.io/cli/text-cost/).

## What does a 30-minute transcript cost?

After signing in, check the current pricing and inputs without uploading a recording.

```sh
npx -y @sandbaseai/cli@latest inspect cohere/transcribe --json
```

In this catalog snapshot, `cohere/transcribe` rounds audio duration up to whole seconds at USD 0.25 per hour. With a known duration of 30 minutes, the estimate is `1800 × 0.25 ÷ 3600 = USD 0.125`. Multiplying the USD 0.004167 reference price by the file count would ignore duration.

This formula uses 600 seconds when duration is unavailable. Before processing a batch, verify the live formula and the duration of each recording.

## Budget for 10,000 text requests

Open the [prefilled calculator](https://sandbaseai.github.io/cli/text-cost/?model=alibaba%2Fqwen3.7-flash&input=1000&output=200) and check the token counts for one request. At example rates of $0.03 per million input tokens and $0.13 per million output tokens, one request costs `(1000 × 0.03 + 200 × 0.13) ÷ 1000000 = $0.000056`. That comes to **$0.56 for 10,000 identical requests**. Multiply the single-request price by the request count. Combining all the inputs can incorrectly trigger a long-context rate.

### Reproduce the estimate and compare related models

If you already have the [sandbase repository](https://github.com/sandbaseai/sandbase), run the last two lines from its root. On Windows you can replace `python3` with `py -3`. Once downloaded, the estimator works offline without an API key.

```sh
git clone https://github.com/sandbaseai/sandbase.git
cd sandbase
python3 examples/python/estimate_text.py alibaba/qwen3.7-flash --input 1000 --output 200
python3 examples/python/estimate_text.py --compare qwen --input 1000 --output 200
```

The first Python command shows the price per request and catalog timestamp. The second ranks matches by cost per request. If the web estimate differs, compare timestamps, exact model IDs and token counts. If the request exceeds the context limit, shorten the input, reserve fewer output tokens or choose a model with a larger context window.

This example assumes uncached text. Images, separate reasoning charges and account discounts can affect the bill. Check current rates with `npx -y @sandbaseai/cli@latest inspect alibaba/qwen3.7-flash` before calling the model.

## Resume an interrupted model request

Check recent runs before resubmitting. Replace `RUN_ID` in the second command with the matching ID to wait for the existing result.

```sh
npx -y @sandbaseai/cli@latest runs list
npx -y @sandbaseai/cli@latest runs get RUN_ID -w
```

## Diagnose a failed request

- **401**　Check which credential the current shell uses with the [key guide](https://sandbaseai.github.io/cli/api-key/). Keep full request headers private.
- **402**　Check the exact ID, organization and remaining quota. Preserve `:free` for free chat models. Data APIs follow separate shared allowance rules. See [free model troubleshooting](https://sandbaseai.github.io/cli/free-models/#http-402).
- **Coming soon**　The listing is a preview. Use the [search guide](https://sandbaseai.github.io/cli/search/#coming-soon) to choose an available alternative.

If the error persists, follow the [support guide](../SUPPORT.md). Record the CLI version, UTC timestamp, request ID and redacted error. Avoid repeating paid requests solely to reproduce a problem.
