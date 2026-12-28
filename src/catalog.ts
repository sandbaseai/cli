export const clientCatalog = [
  { id: "codex", label: "Codex", delivery: "adapter", autoEligible: true, localAuthorization: true, installScriptEligible: true },
  { id: "claude-code", label: "Claude Code", delivery: "adapter", autoEligible: true, localAuthorization: true, installScriptEligible: true },
  { id: "cursor", label: "Cursor", delivery: "adapter", autoEligible: true, localAuthorization: true, installScriptEligible: true },
  { id: "windsurf", label: "Windsurf", delivery: "adapter", autoEligible: true, localAuthorization: true, installScriptEligible: true },
  { id: "gemini-cli", label: "Gemini CLI", delivery: "adapter", autoEligible: true, localAuthorization: true, installScriptEligible: true },
  { id: "opencode", label: "OpenCode", delivery: "adapter", autoEligible: true, localAuthorization: true, installScriptEligible: true },
  { id: "hermes", label: "Hermes", delivery: "adapter", autoEligible: true, localAuthorization: true, installScriptEligible: true },
  { id: "openclaw", label: "OpenClaw", delivery: "adapter", autoEligible: true, localAuthorization: true, installScriptEligible: true },
  { id: "cursor-cli", label: "Cursor CLI", delivery: "adapter", autoEligible: true, localAuthorization: true, installScriptEligible: true },
  { id: "warp", label: "Warp", delivery: "adapter", autoEligible: true, localAuthorization: true, installScriptEligible: true },
  { id: "kimi-cli", label: "Kimi CLI", delivery: "adapter", autoEligible: true, localAuthorization: true, installScriptEligible: true },
  { id: "minimax-code", label: "MiniMax Code", delivery: "adapter", autoEligible: true, localAuthorization: true, installScriptEligible: true },
  { id: "rovo", label: "Rovo CLI", delivery: "adapter", autoEligible: true, localAuthorization: true, installScriptEligible: true },
  { id: "qwen-code", label: "Qwen Code", delivery: "adapter", autoEligible: true, localAuthorization: true, installScriptEligible: true },
  { id: "kiro", label: "Kiro IDE", delivery: "adapter", autoEligible: true, localAuthorization: true, installScriptEligible: true },
  { id: "kiro-cli", label: "Kiro CLI", delivery: "adapter", autoEligible: true, localAuthorization: true, installScriptEligible: true },
  { id: "amp", label: "Amp", delivery: "adapter", autoEligible: true, localAuthorization: true, installScriptEligible: true },
  { id: "crush", label: "Crush", delivery: "adapter", autoEligible: true, localAuthorization: true, installScriptEligible: true },
  { id: "iflow-cli", label: "iFlow CLI (legacy)", delivery: "adapter", autoEligible: true, localAuthorization: true, installScriptEligible: true },
  { id: "antigravity", label: "Antigravity", delivery: "prompt", autoEligible: false, localAuthorization: true, installScriptEligible: true },
  { id: "trae", label: "Trae", delivery: "prompt", autoEligible: false, localAuthorization: true, installScriptEligible: true },
  { id: "qoder", label: "Qoder", delivery: "prompt", autoEligible: false, localAuthorization: true, installScriptEligible: true },
  { id: "workbuddy", label: "WorkBuddy", delivery: "prompt", autoEligible: false, localAuthorization: true, installScriptEligible: true },
  { id: "pi", label: "Pi", delivery: "prompt", autoEligible: false, localAuthorization: true, installScriptEligible: true },
  { id: "claude-desktop", label: "Claude Desktop", delivery: "desktop_import", autoEligible: false, localAuthorization: true, installScriptEligible: true },
  { id: "cowork", label: "Cowork", delivery: "desktop_import", autoEligible: false, localAuthorization: true, installScriptEligible: true },
  { id: "chatgpt", label: "ChatGPT", delivery: "remote_workspace", autoEligible: false, localAuthorization: true, installScriptEligible: true },
] as const;

export type ClientCatalogEntry = (typeof clientCatalog)[number];
export type CatalogClient = ClientCatalogEntry["id"];
export function stableCatalog(): string {
  return JSON.stringify({ schemaVersion: 1, clients: clientCatalog }, null, 2) + "\n";
}

const instructions = {
  adapter: "Connect with the CLI, then restart the client",
  prompt: "Paste the generated prompt into the client",
  desktop_import: "Import the configuration in the desktop app",
  remote_workspace: "Configure MCP in a supported workspace",
};

export function readableCatalog(id?: CatalogClient): string {
  if (id) {
    const entry = clientCatalog.find(item => item.id === id)!;
    const lines = [
      entry.label + " (" + id + ")",
      instructions[entry.delivery] + ".",
      "",
      "To start setup:",
      "  sandbase connect --client " + id,
    ];
    if (entry.delivery === "adapter") {
      lines.push("To check the connection after setup:", "  sandbase doctor --client " + id);
    }
    lines.push("", "https://sandbaseai.github.io/cli/?client=" + id + "#connect");
    return lines.join("\n") + "\n";
  }
  const lines = [clientCatalog.length + " supported clients (not a scan of installed apps)"];
  for (const [delivery, title] of Object.entries(instructions)) {
    lines.push("", title);
    for (const entry of clientCatalog) {
      if (entry.delivery === delivery) lines.push("  " + entry.id.padEnd(17) + entry.label);
    }
  }
  lines.push("", "Preview setup for one ID: sandbase catalog --client codex",
    "Client guides: https://sandbaseai.github.io/cli/guides/",
    "Models and APIs: https://sandbaseai.github.io/cli/catalog/");
  return lines.join("\n") + "\n";
}
