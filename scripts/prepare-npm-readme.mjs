// Run only in the disposable CI checkout before auditing and publishing.
// npm's README.* discovery can select a translation instead of README.md.
import { readFile, writeFile } from "node:fs/promises";

const path = "package.json";
const manifest = JSON.parse(await readFile(path, "utf8"));
if (manifest.name !== "@sandbaseai/cli") throw new Error("Run from the CLI repository root");
manifest.readmeFilename = "README.md";
manifest.readme = await readFile(manifest.readmeFilename, "utf8");
if (!manifest.readme.trim()) throw new Error("Cannot publish an empty README");
await writeFile(path, JSON.stringify(manifest, null, 2) + "\n");
