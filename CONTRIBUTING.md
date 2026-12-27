# Contributing to SandBase CLI

Thanks for helping make AI tools easier to connect. Bug reports, client compatibility fixes, documentation improvements, and focused feature proposals are welcome.

## Before you start

- Search the existing issues and pull requests before opening a duplicate.
- Keep changes focused. Separate unrelated fixes into separate pull requests.
- Never include API keys, access tokens, credentials, or private configuration files in an issue, test fixture, or commit.

## Local development

SandBase CLI requires Node.js 20 or newer.

```sh
git clone https://github.com/sandbaseai/cli.git
cd cli
npm ci --ignore-scripts
npm run lint
npm test
npm run audit:package
```

The package audit verifies the exact files that would be included in the npm tarball. Run it whenever a change affects build output, package metadata, or release configuration.

## Adding a client

1. Link to the client's official documentation for detection, configuration paths and supported MCP transports. Document any environment overrides and their precedence.
2. Register the client in `src/catalog.ts` and `src/clients.ts`. For local MCP clients, check the allowlist in `assets/mcp-bridge.mjs` and path resolution in `src/paths.ts`.
3. Test with a temporary home directory. Cover a clean install, a repeated install, a conflicting user entry and removal. Verify that unrelated entries survive and that a conflict leaves the original file unchanged.
4. Update the supported clients in `README.md` and `llms-install.md`. In your PR, identify the client version and OS you tested and distinguish hands-on checks from fixture tests.

## Refresh browser search and text prices

The English and Chinese catalogs normally read the public index from [sandbaseai/sandbase](https://github.com/sandbaseai/sandbase). The smaller same-site copy is a dated fallback for slow or failed downloads. Its prices are snapshots. See the [catalog data notice](https://github.com/sandbaseai/sandbase/blob/main/NOTICE.md).

With a current checkout of that repository next to this one, run these commands from the CLI root.

```sh
node scripts/build-search-snapshot.mjs ../sandbase/catalog/index.json
npm test
```

Keep `catalog/text-prices.json` and `catalog/models/` next to the source index. The builder checks the required fields of all indexed models against their model records. The command rejects mismatched snapshot times before writing files. Include the matching `docs/assets/search-inputs.json.gz` fallback and both generated `docs/{,zh/}text-cost/index.html` calculators in the same commit.

Check the generated date and row count against the source index and commit both `docs/assets/search-*.json.gz` parts and the generated task examples and embedded free subsets in both catalog HTML files with the source revision in the PR description. The backup is refreshed separately from the daily upstream build.

## Pull requests

A useful pull request includes:

- a concise explanation of the user-facing problem;
- tests for behavior changes and regressions;
- documentation updates when commands, clients, or configuration change;
- confirmation that lint, tests, and the package audit pass locally.

Client adapters must preserve user-managed configuration, reject ambiguous ownership, and roll back only state created by SandBase. Do not weaken these guarantees to add a new client.

By contributing, you agree that your contribution is licensed under the repository's Apache-2.0 license.
