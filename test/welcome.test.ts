import test from "node:test";
import assert from "node:assert/strict";
import { clientCatalog } from "../src/catalog.js";
import { clientAdvice } from "../src/welcome.js";

test("menu numbers, labels and IDs give instructions for only the selected client", () => {
  clientCatalog.forEach(({ id, label }, index) => {
    for (const answer of [id, label, String(index + 1)]) {
      const text = clientAdvice(answer);
      assert.ok(text.includes("sandbase connect --client " + id + "\n"));
      assert.ok(text.endsWith("sandbase doctor --client " + id));
    }
  });
  for (const input of ["0", "-1", "1;echo secret", "auto"]) assert.match(clientAdvice(input), /^Unknown client/);
});
