import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { setTimeout as delay } from "node:timers/promises";
import test from "node:test";
import { openBrowser } from "../src/commands.js";

test("openBrowser does not crash the process when the browser launcher is missing", async () => {
  const originalPath = process.env.PATH;
  const uncaught: Error[] = [];
  const onUncaught = (error: Error) => { uncaught.push(error); };
  process.on("uncaughtException", onUncaught);
  try {
    process.env.PATH = await mkdtemp(`${tmpdir()}/sandbase-empty-path-`);
    await openBrowser("https://example.invalid/authorize");
    await delay(200); // spawn failures are reported asynchronously as an 'error' event
    assert.deepEqual(uncaught.map((error) => error.message), []);
  } finally {
    process.off("uncaughtException", onUncaught);
    process.env.PATH = originalPath;
  }
});
