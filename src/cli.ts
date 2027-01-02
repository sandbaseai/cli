#!/usr/bin/env node
import { parseArgs } from "node:util";
import { connect, doctor, previewAutoConnect, setup, unregister } from "./commands.js";
import { clientList } from "./clients.js";
import { bridgeClients, isBridgeClient, isClient, type BridgeClient, type ConnectClient } from "./types.js";
import { catalogRunner, clientCatalog, readableCatalog, stableCatalog } from "./catalog.js";
import { agentCommands, agentUsage, isAgentCommand, runAgentCommand } from "./agent/commands.js";
import { cliVersion } from "./agent/update.js";

if (Number(process.versions.node.split(".")[0]) < 20) { console.error("SandBase CLI requires Node.js 20 or newer. Upgrade Node.js and retry."); process.exit(1); }
const argv = process.argv.slice(2);
// Forward only the topic. Even "help run ..." must stay read-only.
const [command, ...args] = argv[0] === "help" && argv[1] && !argv[1].startsWith("-")
  ? [argv[1], "--help"] : argv;
const usage = `Usage:
  sandbase llm [list | <agent>]               Connect a coding agent to SandBase models
  sandbase catalog [--client <id>]             List supported clients or preview setup offline
  sandbase catalog --json                      Export the full client list as JSON
  sandbase connect [--client <id>] [--dry-run]  Preview or configure your AI clients
  sandbase setup [--client <client>]            Refresh the local MCP bridge and SandBase Skill after an update, then test connectivity
  sandbase doctor [--client <client>]           Check local configuration and make one real round trip to SandBase
  sandbase unregister [--client <client>]       Remove SandBase-managed local state
  sandbase docs [--zh]                        Print English or Chinese documentation links
  sandbase help mcp                           Find MCP client setup and troubleshooting guides
  sandbase help <command>                     Show command help without running it
  sandbase --version

${agentUsage}

Guides: https://sandbaseai.github.io/cli/
Clients: ${clientList()}`;

if (command === "--version" || command === "-v" || command === "version") { console.log(cliVersion()); process.exit(0); }
if (!command && process.stdin.isTTY && process.stdout.isTTY) {
  const { welcome } = await import("./welcome.js");
  await welcome(usage);
  process.exit(0);
}
if (!command || command === "--help" || command === "-h" || command === "help") { console.log(usage); process.exit(command ? 0 : 2); }
if (command === "mcp") {
  // A help topic only. Never start a bridge or configure a client here.
  const help = args.includes("--help") || args.includes("-h");
  const message = `MCP client setup
  sandbase catalog                 List supported clients offline
  sandbase catalog --client codex  Preview Codex setup offline
  sandbase connect --help          Review connection options before signing in

Client guides: https://sandbaseai.github.io/cli/guides/`;
  if (help) console.log(message);
  else console.error("Use sandbase help mcp for setup instructions.\n" + message);
  process.exit(help ? 0 : 2);
}
if (command === "docs") {
  const zh = args.length === 1 && args[0] === "--zh";
  if (args.length && !zh) {
    const help = args.includes("--help") || args.includes("-h");
    const message = "Usage: sandbase docs [--zh]\nPrint documentation links without opening a browser. Use --zh for Chinese.";
    if (help) console.log(message);
    else console.error(message);
    process.exit(help ? 0 : 2);
  }
  const root = "https://sandbaseai.github.io/cli/" + (zh ? "zh/" : "");
  const topics = [
    ["Install or upgrade", "安装与升级", "#install"],
    ["Windows PowerShell", "Windows PowerShell", "windows/"],
    ["Connect an MCP client", "连接 MCP 客户端", "guides/"],
    ["Browse models and APIs", "搜索模型和 API", "catalog/"],
    ["Check SDKs offline", "离线检查 SDK", "sdk-offline/"],
  ];
  for (const [en, cn, path] of topics) console.log((zh ? cn : en) + "  " + root + path);
  process.exit(0);
}
const commandHelp = new Map([
  ["catalog", "sandbase catalog [--client <id> | --json]\nExample: sandbase catalog --client codex\nYou can also preview an exact display name, such as sandbase catalog --client \"MiniMax Code\".\nList supported AI clients offline. Browse models without signing in at https://sandbaseai.github.io/cli/catalog/\nAfter sign-in, use sandbase search \"web search\"."],
  ["setup", "sandbase setup [--client <id>]\nRefresh the shared MCP bridge, update managed Skills and test connected clients. To sign in, use sandbase connect."],
  ["connect", "sandbase connect [--client <id>] [--dry-run]\nUse --dry-run to detect automatic setup candidates or preview one client with --client.\nAutomatic detection runs client commands. Actual setup may install Skills before browser sign-in."],
  ["doctor", "sandbase doctor [--client <id>]\nCheck configuration and connectivity. Example: sandbase doctor --client codex"],
  ["unregister", "sandbase unregister [--client <id>]\nRemove SandBase-managed local state. Specify --client to limit removal to one client."],
]);
if (commandHelp.has(command) && args.some(arg => arg === "--help" || arg === "-h")) {
  console.log("Usage: " + commandHelp.get(command));
  if (command !== "catalog") console.log("List client IDs with sandbase catalog.");
  process.exit(0);
}
if (command === "llm") { process.exitCode = await (await import("./llm/command.js")).runLLM(args); }
else if (isAgentCommand(command)) { process.exitCode = await runAgentCommand(command, args); }
else {
  const preview = command === "connect" && args.includes("--dry-run");
  if (preview) args.splice(args.indexOf("--dry-run"), 1);
  if (["catalog", "connect", "doctor", "unregister"].includes(command) && args[0]?.startsWith("--client=")) {
    args.splice(0, 1, "--client", args[0].slice("--client=".length));
  }
  // Only offline previews accept display names, including shell-split labels.
  if (command === "catalog" && args[0] === "--client" && args.length > 1 &&
      args.slice(1).every(word => word && !word.startsWith("-"))) {
    const name = args.slice(1).join(" ").toLowerCase();
    const matches = clientCatalog.filter(({ label }) => label.toLowerCase() === name);
    if (matches.length === 1 && matches[0]) args.splice(1, args.length - 1, matches[0].id);
  }
  const at = args.indexOf("--client"); const value = at >= 0 ? args[at + 1] : undefined;
  const client: ConnectClient | undefined = value === undefined || value === "auto" ? "auto" : isClient(value) ? value : undefined;
  const bridgeClient: BridgeClient | undefined = value !== undefined && isBridgeClient(value) ? value : undefined;
  let setupTarget: ConnectClient = "auto";
  if (command === "catalog") {
    if (args.length && !(args.length === 1 && args[0] === "--json") &&
        !(args.length === 2 && at === 0 && value && isClient(value))) {
      console.error("Usage: sandbase catalog [--client <id> | --json]\nRun sandbase catalog to see supported client IDs.");
      suggestClientArgs(args);
      process.exit(2);
    }
  } else if (command === "mcp-bridge") {
    if (!bridgeClient || at !== 0 || args.length !== 2) { console.error(`Usage: sandbase mcp-bridge --client <${bridgeClients.join("|")}>`); process.exit(2); }
  } else if (command === "setup") {
    try {
      // Older setup instructions also supply --email. Never log its value.
      const { values } = parseArgs({ args, options: {
        client: { type: "string", multiple: true }, email: { type: "string" },
      } });
      const selected = values.client?.[0] ?? "auto";
      if ((values.client?.length ?? 0) > 1) throw new Error();
      if (selected !== "auto" && !isClient(selected)) {
        suggestClient(selected);
        throw new Error();
      }
      setupTarget = selected;
    } catch {
      if (args.length > 2 || args[0]?.startsWith("--client=") && args.length === 2) suggestClientArgs(args);
      console.error("Usage: sandbase setup [--client <id>]. List client IDs with sandbase catalog.");
      process.exit(2);
    }
  } else if (!commandHelp.has(command)) {
    const candidates = [...commandHelp.keys(), ...agentCommands, "help", "version"];
    const input = command.toLowerCase();
    if (input === "login" || input === "models") {
      console.error(input === "login"
        ? "To sign in, use sandbase connect. See sandbase connect --help for client options."
        : "Browse models without signing in at https://sandbaseai.github.io/cli/catalog/\nAfter sign-in, use sandbase search \"web search\".");
      process.exit(2);
    }
    const matches = candidates.filter(name => isCloseCommand(input, name));
    const suggestion = candidates.includes(input) ? input : matches.length === 1 ? matches[0] : undefined;
    const help = suggestion === "version" ? "--version" : suggestion && suggestion !== "help" ? suggestion + " --help" : "--help";
    console.error("Unknown command. Try `sandbase " + help + "`.");
    process.exit(2);
  } else if (!client || (args.length !== 0 && (at !== 0 || args.length !== 2 || !value))) {
    console.error("Usage: " + commandHelp.get(command) + "\nList client IDs with sandbase catalog.");
    suggestClientArgs(args);
    process.exit(2);
  }
  const controller = new AbortController(); const signals = ["SIGINT", "SIGTERM"] as const; const abort = () => controller.abort(); for (const signal of signals) process.once(signal, abort);
  try {
    if (command === "catalog") {
      process.stdout.write(args[0] === "--json" ? stableCatalog() : readableCatalog(client === "auto" ? undefined : client));
    }
    else if (command === "mcp-bridge") {
      const runtime = await import(new URL("../assets/mcp-bridge.mjs", import.meta.url).href) as { runMCPBridge(options: { client: BridgeClient; signal: AbortSignal }): Promise<void> };
      await runtime.runMCPBridge({ client: bridgeClient!, signal: controller.signal });
    } else if (command === "setup") { if (!(await setup(undefined, undefined, setupTarget))) process.exitCode = 1; }
    else if (preview) {
      if (client === "auto") await previewAutoConnect();
      else process.stdout.write(readableCatalog(client));
    }
    else if (command === "connect") await connect(client, { signal: controller.signal });
    else if (command === "doctor") { if (!(await doctor(client))) process.exitCode = 1; }
    else await unregister(client);
  } catch (e) { const message = e instanceof Error ? e.message : "Unknown failure"; if (message.includes("fetch failed")) console.error("Authorization response may have been lost. Check SandBase Dashboard for a newly created CLI credential, revoke it if present, then retry."); else console.error(message.replace(/(?:sk|cln)-[A-Za-z0-9_-]+/g, "[REDACTED]")); process.exitCode = 1; }
  finally { for (const signal of signals) process.removeListener(signal, abort); }
}

function suggestClientArgs(args: string[]): void {
  const words = args[0] === "--client" ? args.slice(1) :
    args[0]?.startsWith("--client=") ? [args[0].slice("--client=".length), ...args.slice(1)] : [];
  if (words.length === 1) suggestClient(words[0]);
  // A shell splits unquoted display names. Require an exact match in that case.
  if (words.length === 2 && words.every(word => /^[a-z0-9]+$/i.test(word))) {
    suggestClient(words.join(" "), true);
  }
}

// Offer only read-only previews. Never pass a guessed ID to a setup or removal command.
function suggestClient(value?: string, exactOnly = false): void {
  if (!value || !/^[a-zA-Z0-9][a-zA-Z0-9 _-]{2,31}$/.test(value)) return;
  const input = value.toLowerCase().trim().replace(/[ _]+/g, "-");
  const compact = input.replaceAll("-", "");
  const exact = clientCatalog.filter(({ id, label }) =>
    id.replaceAll("-", "") === compact || label.toLowerCase().replaceAll(" ", "") === compact);
  const matches = exact.length || exactOnly ? exact : clientCatalog.filter(({ id }) =>
    id.startsWith(input + "-") || isCloseCommand(input, id));
  if (matches.length) {
    console.error("Preview matching clients offline:");
    for (const { id } of matches) console.error("  " + catalogRunner() + " catalog --client " + id);
  }
}

// Accept one insertion, deletion, substitution or adjacent swap. Never run a guess.
function isCloseCommand(input: string, name: string): boolean {
  if (Math.abs(input.length - name.length) > 1) return false;
  let i = 0;
  while (i < input.length && input[i] === name[i]) i++;
  if (input.length > name.length) return input.slice(i + 1) === name.slice(i);
  if (input.length < name.length) return input.slice(i) === name.slice(i + 1);
  return input.slice(i + 1) === name.slice(i + 1) ||
    (input[i] === name[i + 1] && input[i + 1] === name[i] && input.slice(i + 2) === name.slice(i + 2));
}
