# Check API prices and shared quota before a call

[简体中文](price-check.zh-CN.md) · [Project home](../README.md)

Suppose you want to add web search to an assistant. Identify the API, check the inputs and estimate the budget before running it. These commands do not run a search. [Sign in first](first-client.md) for current data.

## Find a stable ID

```sh
sandbase search "web search" --vendor exa -t api -l 3
sandbase inspect exa/search --json
sandbase balance --json
```

Skip discovery if you know the full ID. Inspection describes one API. Balance reports the current organization’s allowance. Save the exact ID for future use because search rankings can change.

| Field | Decision |
|---|---|
| `inputSchema.required` | Exa Search needs `query`. Inspection needs no search text. |
| `pricing.base_price` | Check the billing unit before comparing prices. Per-call rates and token prices use different units. |
| `pricing.free_quota` | Check eligibility for the shared allowance. Budget at list price if the flag is absent. |
| `free_api_quota.remaining` | This is an organization-wide balance. Other members may use it too. |

At a hypothetical rate of USD 0.01 per call, 200 calls would cost USD 2 at list price. For token pricing, use the [text cost calculator](https://sandbaseai.github.io/cli/text-cost/).

## Diagnose a failed request

- **401**　Check which credential the current shell uses with the [key guide](https://sandbaseai.github.io/cli/api-key/). Keep full request headers private.
- **402**　Check the exact ID, organization and remaining quota. Preserve `:free` for free chat models. Data APIs follow separate shared allowance rules. See [free model troubleshooting](https://sandbaseai.github.io/cli/free-models/#http-402).
- **Coming soon**　The listing is a preview. Use the [search guide](https://sandbaseai.github.io/cli/search/#coming-soon) to choose an available alternative.

If the error persists, follow the [support guide](../SUPPORT.md). Record the CLI version, UTC timestamp, request ID and redacted error. Avoid repeating paid requests solely to reproduce a problem.
