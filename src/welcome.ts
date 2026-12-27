import { createInterface } from "node:readline/promises";
import { clientCatalog } from "./catalog.js";

export function clientAdvice(input: string): string {
  const value = input.trim().toLowerCase();
  const client = clientCatalog.find(({ id, label }, index) =>
    value === String(index + 1) || value === id || value === label.toLowerCase());
  if (!client) return "Unknown client. Run sandbase catalog --json to list supported IDs.";
  return [
    "To sign in and configure " + client.label + ", run:",
    "  sandbase connect --client " + client.id,
    "If no browser opens, open the printed URL on a trusted device.",
    "Then check the connection (contacts SandBase):",
    "  sandbase doctor --client " + client.id,
  ].join("\n");
}

export async function welcome(usage: string): Promise<void> {
  console.log("SandBase · Choose a client for setup instructions. No changes will be made.");
  clientCatalog.forEach(({ label }, index) => console.log("  " + (index + 1) + ". " + label));
  const terminal = createInterface({ input: process.stdin, output: process.stdout });
  const controller = new AbortController();
  terminal.once("close", () => controller.abort());
  terminal.once("SIGINT", () => terminal.close());
  try {
    const answer = (await terminal.question("Number or client ID · h for help · Enter to quit > ",
      { signal: controller.signal })).trim();
    if (answer) console.log(answer === "h" ? usage : clientAdvice(answer));
  } catch (error) {
    if (!controller.signal.aborted) throw error;
  } finally {
    terminal.close();
  }
}
