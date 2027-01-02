import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { clientCatalog, stableCatalog } from "../src/catalog.js";
import { clients } from "../src/types.js";
import { doctor, unregister } from "../src/commands.js";
import { sandbaseSkillRelease } from "../src/skills-cli.js";
const cli = join(process.cwd(), "dist", "cli.js");

test("doctor uses the packaged sandbase entry point for every client", async () => {
  for (const client of clients) {
    const root = await mkdtemp(join(tmpdir(), `sandbase-doctor-${client}-`));
    const result = spawnSync(process.execPath, [cli, "doctor", "--client", client], {
      encoding: "utf8",
      env: { ...process.env, HOME: root, KIRO_HOME: join(root, ".kiro"), MINIMAX_DATA_DIR: join(root, ".minimax"), PWD: root, SANDBASE_HOME: join(root, ".sandbase") },
    });
    assert.equal(result.status, 1);
    assert.match(result.stdout, new RegExp(`^${client}:`));
  }
});

test("doctor on a machine with no sign-in ends with a plain next step on stderr", async () => {
  for (const client of ["claude-code", "kiro-cli", "openclaw", "minimax-code"] as const) {
    const root = await mkdtemp(join(tmpdir(), `sandbase-doctor-summary-${client}-`));
    const result = spawnSync(process.execPath, [cli, "doctor", "--client", client], {
      encoding: "utf8",
      env: { ...process.env, HOME: root, KIRO_HOME: join(root, ".kiro"), MINIMAX_DATA_DIR: join(root, ".minimax"), PWD: root, SANDBASE_HOME: join(root, ".sandbase"), SANDBASE_DOCTOR_NETWORK: "0" },
    });
    assert.equal(result.status, 1);
    if (client === "openclaw" && /mcp=(failed|confirmation_required)/.test(result.stdout)) {
      assert.doesNotMatch(result.stderr, /sandbase connect/);
    } else {
      assert.ok(result.stderr.includes(`sandbase connect --client ${client}`));
    }
    if (client === "minimax-code") {
      assert.match(result.stdout, /next_step=Run sandbase connect --client minimax-code/);
      assert.doesNotMatch(result.stdout, /Restart MiniMax Code/);
    }
    assert.doesNotMatch(result.stdout, /Summary:/);
    assert.doesNotMatch(result.stdout, /real-client matrix/);
    assert.doesNotMatch(result.stdout, /is missing [A-Z]/, "next-step fragments are joined as sentences");
  }
});
test("unregister uses the packaged sandbase entry point for every client", async () => {
  for (const client of clients) {
    const root = await mkdtemp(join(tmpdir(), `sandbase-unregister-${client}-`));
    const result = spawnSync(process.execPath, [cli, "unregister", "--client", client], {
      encoding: "utf8",
      env: { ...process.env, HOME: root, KIRO_HOME: join(root, ".kiro"), MINIMAX_DATA_DIR: join(root, ".minimax"), PWD: root, SANDBASE_HOME: join(root, ".sandbase") },
    });
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, new RegExp(`^(?:Removed local SandBase |${client}: )`));
  }
});

test("connect without --client enters auto mode instead of selecting one client", async t => {
  const root = await mkdtemp(join(tmpdir(), "sandbase-connect-auto-cli-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  // A temporary HOME and PATH do not hide system-wide macOS applications.
  const preload = join(root, "empty-applications.cjs");
  await writeFile(preload, `
    const fs = require("node:fs");
    const exists = fs.existsSync;
    fs.existsSync = path => !String(path).startsWith("/Applications/") && exists(path);
    require("node:module").syncBuiltinESMExports();
  `);
  const result = spawnSync(process.execPath, ["--require", preload, cli, "connect"], {
    encoding: "utf8",
    timeout: 15000,
    cwd: root,
    env: { HOME: root, USERPROFILE: root, SANDBASE_HOME: join(root, ".sandbase"), PATH: root,
      SANDBASE_API_URL: "http://127.0.0.1:1" },
  });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /No installed compatible clients support automatic MCP configuration/);
  assert.doesNotMatch(result.stdout, /Open this URL to authorize/);
});

test("connect dry run lists detected candidates without authorization or setup", async t => {
  const root = await mkdtemp(join(tmpdir(), "sandbase-preview-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const preload = join(root, "probes.cjs");
  await writeFile(preload, `
    const fs = require("node:fs");
    const exists = fs.existsSync;
    fs.existsSync = path => !String(path).startsWith("/Applications/") && exists(path);
    require("node:child_process").spawnSync = (name) => ({
      status: ["codex", "openclaw"].includes(name) ? 0 : 1, stdout: "private probe output"
    });
    global.fetch = () => { throw new Error("unexpected authorization"); };
    require("node:module").syncBuiltinESMExports();
  `);
  const run = (...args: string[]) => spawnSync(process.execPath, ["--require", preload, cli, "connect", ...args], {
    cwd: root, timeout: 10000, encoding: "utf8", env: { HOME: root, USERPROFILE: root, PATH: root },
  });
  for (const args of [["--dry-run"], ["--client=auto", "--dry-run"]]) {
    const result = run(...args);
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /Codex .*MCP/);
    assert.match(result.stdout, /OpenClaw .*ClawHub/);
    assert.doesNotMatch(result.stdout, /private probe output|authorize|https:/);
  }
  for (const args of [["--dry-run", "--client=codex"], ["--client", "codex", "--dry-run"]]) {
    const result = run(...args);
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /doctor --client codex/);
    assert.doesNotMatch(result.stdout, /OpenClaw/);
  }
  for (const args of [["--dry-run"], ["--client"], ["--client", "unknown"], ["--apply"]]) {
    assert.equal(run("--dry-run", ...args).status, 2);
  }
  assert.deepEqual(await readdir(root), ["probes.cjs"]);
});

test("default doctor and unregister only act on installed automatic adapters", async () => {
  const root = await mkdtemp(join(tmpdir(), "sandbase-default-maintenance-"));
  const codexHome = join(root, ".codex");
  const cursorHome = join(root, ".cursor");
  await mkdir(codexHome, { recursive: true });
  await mkdir(cursorHome, { recursive: true });
  await writeFile(join(codexHome, "config.toml"), '# >>> sandbase managed >>>\n[mcp_servers.sandbase]\ncommand = "node"\nargs = ["/sandbase-mcp-bridge.mjs", "--client", "codex"]\nenv = { SANDBASE_CLI_MANAGED = "1" }\n# <<< sandbase managed <<<\n');
  await writeFile(join(cursorHome, "mcp.json"), '{"mcpServers":{"sandbase":{"command":"node","args":["bridge","--client","cursor"],"env":{"SANDBASE_CLI_MANAGED":"1"}}}}\n');
  const removed: string[] = [];
  const output: string[] = [];
  const previousLog = console.log;
  const previousEnv = { HOME: process.env.HOME, CODEX_HOME: process.env.CODEX_HOME, SANDBASE_HOME: process.env.SANDBASE_HOME };
  const store = {
    get: async (client: string) => client === "codex" ? { keyPrefix: "sk-cli-test", mcpUrl: "https://example.test/v1/mcp", scope: ["mcp:invoke"] } : undefined,
    remove: async (client: string) => void removed.push(client),
    save: async () => undefined,
  };
  const detect = (client: string) => ({ installed: client === "codex" || client === "cursor" || client === "openclaw", detail: "test" });
  console.log = (message: string) => void output.push(message);
  process.env.HOME = root;
  process.env.CODEX_HOME = codexHome;
  process.env.SANDBASE_HOME = join(root, ".sandbase");
  try {
    const openClawRunner = async () => ({ code: 0, stdout: JSON.stringify({ name: "sandbase", source: "workspace", homepage: "https://clawhub.ai/joeliu926/skills/sandbase" }), stderr: "" });
    assert.equal(await doctor("auto", store as never, detect as never, undefined, undefined, openClawRunner), false);
    await unregister("auto", store as never, detect as never, undefined, undefined, openClawRunner);
  } finally {
    console.log = previousLog;
    for (const [key, value] of Object.entries(previousEnv)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; }
  }
  assert.deepEqual(removed, ["codex", "cursor"]);
  assert.doesNotMatch(await readFile(join(codexHome, "config.toml"), "utf8"), /mcp_servers\.sandbase/);
  assert.doesNotMatch(await readFile(join(cursorHome, "mcp.json"), "utf8"), /sandbase/);
  assert.ok(output.some(line => line.startsWith("codex:")));
  assert.ok(output.some(line => line.startsWith("cursor:")));
  assert.ok(output.some(line => line.startsWith("openclaw:") && line.includes("mcp=")));
});

test("doctor uses source-specific Skills CLI readback for Kiro", async () => {
  const calls: string[][] = []; let listCount = 0; const output: string[] = []; const previousLog = console.log;
  const isolatedHome = await mkdtemp(join(tmpdir(), "sandbase-kiro-maintenance-"));
  const previousKiroHome = process.env.KIRO_HOME;
  const previousPwd = process.env.PWD;
  process.env.KIRO_HOME = join(isolatedHome, ".kiro");
  process.env.PWD = isolatedHome;
  const runner = async (args: readonly string[]) => {
    calls.push([...args]);
    if (args[0] === "--version") return { code: 0, stdout: "skills 1.5.20", stderr: "" };
    if (args[0] === "add" || args[0] === "remove") return { code: 0, stdout: "", stderr: "" };
    listCount++;
    return { code: 0, stdout: listCount === 3 ? "third-party skill" : sandbaseSkillRelease.sourceArg, stderr: "" };
  };
  console.log = (message: string) => void output.push(message);
  try {
    assert.equal(await doctor("kiro-cli", {} as never, () => ({ installed: true, detail: "fixture" }), runner, async json => json === sandbaseSkillRelease.sourceArg), true);
  } finally {
    console.log = previousLog;
    if (previousKiroHome === undefined) delete process.env.KIRO_HOME; else process.env.KIRO_HOME = previousKiroHome;
    if (previousPwd === undefined) delete process.env.PWD; else process.env.PWD = previousPwd;
  }
  assert.deepEqual(calls, [
    ["--version"], ["add", sandbaseSkillRelease.sourceArg, "--agent", "kiro-cli", "--list"], ["list", "-g", "-a", "kiro-cli", "--json"],
  ]);
  assert.match(output[0]!, /mcp=not_configured, skill=already_installed/);
});

test("Kiro unregister removes independently owned MCP and Skill state", async () => {
  const root = await mkdtemp(join(tmpdir(), "sandbase-kiro-unregister-"));
  const config = join(root, ".kiro", "settings", "mcp.json");
  const bridge = join(root, ".sandbase", "bin", "sandbase-mcp-bridge.mjs");
  await mkdir(join(config, ".."), { recursive: true });
  await writeFile(config, JSON.stringify({ mcpServers: { sandbase: { command: `node ${JSON.stringify(bridge)} --client kiro-cli` } } }) + "\n");
  const previous = { HOME: process.env.HOME, SANDBASE_HOME: process.env.SANDBASE_HOME, PWD: process.env.PWD };
  process.env.HOME = root;
  process.env.SANDBASE_HOME = join(root, ".sandbase");
  process.env.PWD = join(root, "project");
  const removed: string[] = [];
  const store = {
    get: async () => ({ credential: "test-secret", credentialId: "key", keyPrefix: "sk-cli-test", client: "kiro-cli", scope: ["mcp:invoke"], mcpUrl: "https://example.test/v1/mcp", createdAt: "now" }),
    save: async () => undefined,
    remove: async (client: string) => void removed.push(client),
  };
  let skillListCount = 0;
  const skillsRunner = async (args: readonly string[]) => {
    if (args[0] === "--version") return { code: 0, stdout: "skills 1.5.20", stderr: "" };
    if (args[0] === "add" || args[0] === "remove") return { code: 0, stdout: "", stderr: "" };
    skillListCount++;
    return { code: 0, stdout: skillListCount === 1 ? sandbaseSkillRelease.sourceArg : "not installed", stderr: "" };
  };
  const bRunner = async (_client: string, args: readonly string[]) => {
    if (args[1] === "remove" && args.at(-1) !== "--help") await writeFile(config, '{"mcpServers":{}}\n');
    return { code: 0, stdout: "supported", stderr: "" };
  };
  try {
    await unregister("kiro-cli", store as never, () => ({ installed: true, detail: "fixture" }), skillsRunner, async output => output === sandbaseSkillRelease.sourceArg, undefined, undefined, undefined, bRunner as never);
    assert.deepEqual(removed, ["kiro-cli"]);
    assert.doesNotMatch(await readFile(config, "utf8"), /sandbase/);
  } finally {
    for (const [key, value] of Object.entries(previous)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; }
  }
});

test("Kiro unregister restores MCP and credential when Skill removal readback fails", async () => {
  const root = await mkdtemp(join(tmpdir(), "sandbase-kiro-unregister-rollback-"));
  const config = join(root, ".kiro", "settings", "mcp.json");
  const bridge = join(root, ".sandbase", "bin", "sandbase-mcp-bridge.mjs");
  await mkdir(join(config, ".."), { recursive: true });
  const original = JSON.stringify({ mcpServers: { sandbase: { command: `node ${JSON.stringify(bridge)} --client kiro-cli` } } }, null, 2) + "\n";
  await writeFile(config, original);
  const previous = { HOME: process.env.HOME, SANDBASE_HOME: process.env.SANDBASE_HOME, PWD: process.env.PWD };
  process.env.HOME = root;
  process.env.SANDBASE_HOME = join(root, ".sandbase");
  process.env.PWD = join(root, "project");
  const credential = { credential: "test-secret", credentialId: "key", keyPrefix: "sk-cli-test", client: "kiro-cli" as const, scope: ["mcp:invoke"], mcpUrl: "https://example.test/v1/mcp", createdAt: "now" };
  const saved: unknown[] = [];
  const store = { get: async () => credential, remove: async () => undefined, save: async (value: unknown) => void saved.push(value) };
  const skillsRunner = async (args: readonly string[]) => {
    if (args[0] === "--version") return { code: 0, stdout: "skills 1.5.20", stderr: "" };
    if (args[0] === "add" || args[0] === "remove") return { code: 0, stdout: "", stderr: "" };
    return { code: 0, stdout: sandbaseSkillRelease.sourceArg, stderr: "" };
  };
  const bRunner = async (_client: string, args: readonly string[]) => {
    if (args[1] === "remove" && args.at(-1) !== "--help") await writeFile(config, '{"mcpServers":{}}\n');
    return { code: 0, stdout: "supported", stderr: "" };
  };
  try {
    await assert.rejects(unregister("kiro-cli", store as never, () => ({ installed: true, detail: "fixture" }), skillsRunner, async output => output === sandbaseSkillRelease.sourceArg, undefined, undefined, undefined, bRunner as never), /could not prove native Skill removal/);
    assert.equal(await readFile(config, "utf8"), original);
    assert.deepEqual(saved, [credential]);
  } finally {
    for (const [key, value] of Object.entries(previous)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; }
  }
});

test("A1 unregister restores managed configuration when credential removal fails", async () => {
  const root = await mkdtemp(join(tmpdir(), "sandbase-a1-unregister-rollback-"));
  const config = join(root, ".config", "opencode", "opencode.json");
  const bridge = join(root, ".sandbase", "bin", "sandbase-mcp-bridge.mjs");
  await mkdir(join(config, ".."), { recursive: true });
  const original = JSON.stringify({
    theme: "dark",
    mcp: { servers: { sandbase: { type: "local", command: ["node", bridge, "--client", "opencode"], enabled: true } } },
  }, null, 2) + "\n";
  await writeFile(config, original);
  const previousEnv = { HOME: process.env.HOME, SANDBASE_HOME: process.env.SANDBASE_HOME };
  process.env.HOME = root;
  process.env.SANDBASE_HOME = join(root, ".sandbase");
  const store = {
    get: async () => ({ credential: "test-secret", credentialId: "key", keyPrefix: "sk-cli-ab", client: "opencode", scope: ["mcp:invoke"], mcpUrl: "https://example.test/v1/mcp", createdAt: "now" }),
    save: async () => undefined,
    remove: async () => { throw new Error("credential store unavailable"); },
  };
  const runner = async (_client: string, args: readonly string[]) => ({ code: 0, stdout: args.join(" ") === "mcp list" ? "no servers" : "", stderr: "" });
  try {
    await assert.rejects(unregister("opencode", store as never, () => ({ installed: true, detail: "fixture" }), undefined, undefined, undefined, undefined, runner as never), /credential store unavailable/);
    assert.equal(await readFile(config, "utf8"), original);
  } finally {
    for (const [key, value] of Object.entries(previousEnv)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; }
  }
});

test("module B unregister restores managed configuration when credential removal fails", async () => {
  const root=await mkdtemp(join(tmpdir(),"sandbase-b-unregister-rollback-")),config=join(root,".cursor","mcp.json"),bridge=join(root,".sandbase","bin","sandbase-mcp-bridge.mjs");await mkdir(join(config,".."),{recursive:true});const original=JSON.stringify({theme:"dark",mcpServers:{sandbase:{command:"node",args:[bridge,"--client","cursor-cli"]}}},null,2)+"\n";await writeFile(config,original);const previous={HOME:process.env.HOME,SANDBASE_HOME:process.env.SANDBASE_HOME,PWD:process.env.PWD};process.env.HOME=root;process.env.SANDBASE_HOME=join(root,".sandbase");process.env.PWD=join(root,"project");const credential={credential:"test-secret",credentialId:"key",keyPrefix:"sk-cli-ab",client:"cursor-cli" as const,scope:["mcp:invoke"],mcpUrl:"https://example.test/v1/mcp",createdAt:"now"};const store={get:async()=>credential,save:async()=>{},remove:async()=>{throw new Error("credential store unavailable")}};const runner=async(_client:string,args:readonly string[])=>({code:0,stdout:args[1]==="list"?"no servers":"supported",stderr:""});try{await assert.rejects(unregister("cursor-cli",store as never,()=>({installed:true,detail:"fixture"}),undefined,undefined,undefined,undefined,undefined,runner as never),/credential store unavailable/);assert.equal(await readFile(config,"utf8"),original);}finally{for(const[key,value]of Object.entries(previous)){if(value===undefined)delete process.env[key];else process.env[key]=value;}}
});

test("doctor accepts --client=value without switching to auto", async () => {
  const root = await mkdtemp(join(tmpdir(), "sandbase-doctor-equals-"));
  const result = spawnSync(process.execPath, [cli, "doctor", "--client=minimax-code"], {
    encoding: "utf8",
    env: { ...process.env, HOME: root, SANDBASE_HOME: root, MINIMAX_DATA_DIR: root },
  });
  assert.equal(result.status, 1);
  assert.equal(result.stdout.trim().split("\n").length, 1);
  assert.match(result.stdout, /^minimax-code:/);
});

test("catalog lists clients and previews one setup without writing state", async () => {
  const root = await mkdtemp(join(tmpdir(), "sandbase-catalog-"));
  const env = { HOME: root, SANDBASE_HOME: root, PATH: root };
  const run = (...args: string[]) => spawnSync(process.execPath, [cli, "catalog", ...args], { encoding: "utf8", env, timeout: 5000 });
  const list = run();
  assert.equal(list.status, 0);
  for (const { id, label } of clientCatalog) {
    assert.ok(list.stdout.split("\n").some(line => line.trim().startsWith(id + " ") && line.endsWith(label)), id);
  }
  assert.equal(run("--json").stdout, stableCatalog());
  for (const id of ["cursor-cli", "claude-desktop", "trae", "chatgpt"]) {
    const result = run("--client=" + id);
    assert.equal(result.status, 0);
    assert.ok(result.stdout.includes("sandbase connect --client " + id));
    assert.equal(result.stdout.includes("sandbase doctor"), id === "cursor-cli");
    assert.equal(result.stdout, run("--client", id).stdout);
  }
  for (const args of [["--client"], ["--client=auto"], ["--client", "unknown"], ["--json", "--client", "codex"]]) {
    const result = run(...args);
    assert.equal(result.status, 2);
    assert.equal(result.stdout, "");
  }
  const { readdir } = await import("node:fs/promises");
  assert.deepEqual(await readdir(root), []);
});

test("help advertises the read-only client catalog", () => {
  const result = spawnSync(process.execPath, [cli, "--help"], { encoding: "utf8" });
  assert.match(result.stdout, /sandbase catalog --json/);
});

test("invalid client flags never fall back to auto", async () => {
  const root = await mkdtemp(join(tmpdir(), "sandbase-invalid-client-"));
  const env = { ...process.env, HOME: root, SANDBASE_HOME: root, PATH: root, SANDBASE_API_URL: "http://127.0.0.1:1" };
  for (const command of ["connect", "unregister", "doctor"]) {
    for (const args of [["--clinet", "cursor"], ["--client="], ["--client", "cursor", "--client", "codex"]]) {
      const result = spawnSync(process.execPath, [cli, command, ...args], { encoding: "utf8", env, cwd: root, timeout: 5000 });
      assert.equal(result.status, 2);
      assert.match(result.stderr, /Usage:/);
    }
  }
});

test("onboarding help exits before any setup or sign-in", async () => {
  const root = await mkdtemp(join(tmpdir(), "sandbase-help-"));
  const env = { HOME: root, SANDBASE_HOME: root, PATH: root };
  for (const command of ["connect", "doctor", "unregister", "setup", "catalog"]) {
    const result = spawnSync(process.execPath, [cli, command, "--help"], { encoding: "utf8", env, timeout: 5000 });
    assert.equal(result.status, 0, result.stderr);
    assert.ok(result.stdout.startsWith("Usage: sandbase " + command));
    assert.doesNotMatch(result.stdout, /bridge: status=|next_step=/);
    assert.equal(result.stderr, "");
  }
  const { readdir } = await import("node:fs/promises");
  assert.deepEqual(await readdir(root), []);
});

test("setup rejects invalid scope before refresh and keeps the selected client in the next step", async () => {
  const root = await mkdtemp(join(tmpdir(), "sandbase-setup-scope-"));
  const env = { HOME: root, SANDBASE_HOME: root, MINIMAX_DATA_DIR: root, PATH: root };
  for (const args of [["--dry-run"], ["--clinet", "codex"], ["--client", "unknown"], ["--client=codex", "--client=cursor"], ["--client"]]) {
    const result = spawnSync(process.execPath, [cli, "setup", ...args], { env, encoding: "utf8" });
    assert.equal(result.status, 2);
    assert.equal(result.stdout, "");
  }
  const result = spawnSync(process.execPath, [cli, "setup", "--client=minimax-code"], { env, encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /sandbase connect --client minimax-code/);
  assert.doesNotMatch(result.stdout, /@latest/);
});

test("older OpenClaw gets upgrade guidance without a contradictory login prompt", { skip: process.platform === "win32" }, async () => {
  const root = await mkdtemp(join(tmpdir(), "sandbase-old-openclaw-"));
  await writeFile(join(root, "openclaw"), "#!/bin/sh\nif [ \"$1\" = --version ]; then echo OpenClaw 2026.3.13; exit 0; fi\necho \"error: unknown command 'mcp'\" >&2\nexit 1\n", { mode: 0o755 });
  for (const command of ["doctor", "connect"]) {
    const result = spawnSync(process.execPath, [cli, command, "--client", "openclaw"], {
      encoding: "utf8", timeout: 10000,
      env: { ...process.env, PATH: root + ":/usr/bin:/bin", HOME: root, SANDBASE_HOME: join(root, ".sandbase"), SANDBASE_DOCTOR_NETWORK: "0", SANDBASE_API_URL: "http://127.0.0.1:1" }
    });
    assert.equal(result.status, 1);
    assert.match(result.stdout + result.stderr, /Update OpenClaw/);
    assert.doesNotMatch(result.stderr, /sandbase connect/);
  }
});

test("offline previews accept exact display names and print canonical commands", () => {
  for (const [args, id] of [
    [["--client", "MiniMax Code"], "minimax-code"],
    [["--client=Claude", "Code"], "claude-code"],
    [["--client", "kiro", "ide"], "kiro"],
    [["--client", "Cursor", "CLI"], "cursor-cli"],
    [["--client", "Pi"], "pi"],
  ] as const) {
    const preview = (...flags: string[]) =>
      spawnSync(process.execPath, [cli, "catalog", ...flags], { encoding: "utf8" });
    const result = preview(...args);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout, preview("--client", id).stdout);
  }
});

test("invalid client IDs suggest only offline previews without running a guess", () => {
  for (const [command, value, ids] of [
    ["connect", "Claude Code", ["claude-code"]],
    ["connect", "claude", ["claude-code", "claude-desktop"]],
    ["doctor", "gemini", ["gemini-cli"]],
    ["setup", "Kiro IDE", ["kiro"]],
    ["unregister", "coedx", ["codex"]],
    ["catalog", "MiniMaxCode", ["minimax-code"]],
    ["catalog", "private-value", []],
  ] as const) {
    const result = spawnSync(process.execPath, [cli, command, "--client", value], { encoding: "utf8" });
    assert.equal(result.status, 2);
    assert.equal(result.stdout, "");
    assert.deepEqual(result.stderr.split("\n").filter(line => line.startsWith("  sandbase ")),
      ids.map(id => "  sandbase catalog --client " + id));
    assert.ok(!result.stderr.includes("private-value"));
  }
});

test("unquoted client labels offer exact offline previews only", () => {
  for (const [command, args, id] of [
    ["connect", ["--client", "Claude", "Code"], "claude-code"],
    ["connect", ["--client=MiniMax", "Code"], "minimax-code"],
    ["setup", ["--client", "Kiro", "IDE"], "kiro"],
    ["unregister", ["--client", "Cursor", "CLI"], "cursor-cli"],
    ["doctor", ["--client", "Gemini", "CLI"], "gemini-cli"],
    ["catalog", ["--client", "Claude", "Cod"], ""],
    ["connect", ["--client", "Cursor", "private-value"], ""],
  ] as const) {
    const result = spawnSync(process.execPath, [cli, command, ...args], { encoding: "utf8" });
    assert.equal(result.status, 2);
    assert.equal(result.stdout, "");
    assert.deepEqual(result.stderr.split("\n").filter(line => line.startsWith("  sandbase ")),
      id ? ["  sandbase catalog --client " + id] : []);
    assert.ok(!result.stderr.includes("private-value"));
  }
});

test("invalid commands suggest only unambiguous help without echoing input", () => {
  for (const [input, help] of [
    ["serach", "search --help"], ["inspct", "inspect --help"], ["connectt", "connect --help"],
    ["catalag", "catalog --help"], ["RUN", "run --help"], ["runn", "--help"], ["private-value", "--help"],
  ] as const) {
    const result = spawnSync(process.execPath, [cli, input, "secret-argument"], { encoding: "utf8" });
    assert.equal(result.status, 2);
    assert.equal(result.stdout, "");
    assert.equal(result.stderr.trim(), "Unknown command. Try `sandbase " + help + "`.");
  }
});

test("first-time login and models guesses give safe next steps without running commands", () => {
  for (const [input, expected] of [
    ["login", /sandbase connect --help/],
    ["MODELS", /https:\/\/sandbaseai\.github\.io\/cli\/catalog\/\nAfter sign-in, use sandbase search/],
  ] as const) {
    const result = spawnSync(process.execPath, [cli, input, "private-value"], { encoding: "utf8" });
    assert.equal(result.status, 2);
    assert.equal(result.stdout, "");
    assert.match(result.stderr, expected);
    assert.doesNotMatch(result.stderr, /private-value/);
  }
});

test("MCP setup guidance never forwards client arguments to the bridge", () => {
  for (const flag of [[], ["-h"]]) {
    const result = spawnSync(process.execPath, [cli, "mcp", "--client", "private-value", ...flag], { encoding: "utf8" });
    assert.equal(result.status, flag.length ? 0 : 2);
    assert.equal(flag.length ? result.stderr : result.stdout, "");
    const text = result.stdout + result.stderr;
    assert.match(text, /sandbase catalog --client codex/);
    assert.match(text, /sandbase connect --help/);
    assert.ok(text.includes("https://sandbaseai.github.io/cli/guides/"));
    assert.doesNotMatch(text, /private-value/);
  }
});

test("help topics match --help and discard trailing arguments", () => {
  for (const topic of ["search", "inspect", "run", "keys", "connect", "unregister", "catalog", "docs", "mcp"]) {
    const expected = spawnSync(process.execPath, [cli, topic, "--help"], { encoding: "utf8" });
    const result = spawnSync(process.execPath, [cli, "help", topic, "ignored"], { encoding: "utf8" });
    assert.equal(result.status, 0);
    assert.equal(result.stderr, "");
    assert.ok(expected.stdout.length > 0);
    assert.equal(result.stdout, expected.stdout);
  }
});

test("guest recovery uses the invoking launcher for sign-in and key storage", async () => {
  const root = await mkdtemp(join(tmpdir(), "sandbase-guest-"));
  for (const npm_command of ["exec", "run-script"]) {
    const runner = npm_command === "exec"
      ? (process.platform === "win32" ? "npx.cmd" : "npx") + " -y @sandbaseai/cli@latest"
      : "sandbase";
    const env = { HOME: root, SANDBASE_HOME: root, npm_command };
    const guest = spawnSync(process.execPath, [cli, "inspect", "exa/search"], { encoding: "utf8", env });
    assert.equal(guest.status, 1);
    assert.ok(guest.stderr.includes("`" + runner + " connect`"));
    assert.ok(guest.stderr.includes("`" + runner + " keys add -k -`"));
    const scoped = spawnSync(process.execPath, [cli, "balance", "--client", "codex", "--json"], { encoding: "utf8", env });
    assert.equal(scoped.status, 1);
    assert.ok(JSON.parse(scoped.stdout).error.hint.includes("`" + runner + " connect --client codex`"));
  }
});

test("docs links directly to existing localized pages without client state", async () => {
  const root = await mkdtemp(join(tmpdir(), "sandbase-docs-"));
  try {
    const env = { HOME: root, SANDBASE_HOME: root };
    const manifest = JSON.parse(await readFile("package.json", "utf8"));
    assert.equal(manifest.homepage, "https://sandbaseai.github.io/cli/");
    for (const locale of ["", "zh/"]) {
      const args = locale ? ["docs", "--zh"] : ["docs"];
      const result = spawnSync(process.execPath, [cli, ...args], { env, encoding: "utf8" });
      assert.equal(result.status, 0);
      assert.equal(result.stderr, "");
      assert.ok(result.stdout.includes(locale ? "安装与升级" : "Install or upgrade"));
      const paths = ["#install", "windows/", "guides/", "catalog/", "sdk-offline/"];
      assert.deepEqual(result.stdout.match(/https:\/\/\S+/g), paths.map(path => manifest.homepage + locale + path));
      for (const path of paths) {
        const html = await readFile("docs/" + locale + path.split("#")[0] + "index.html", "utf8");
        if (path === "#install") assert.ok(html.includes('id="install"'));
      }
    }
    const invalid = spawnSync(process.execPath, [cli, "docs", "private-value"], { env, encoding: "utf8" });
    assert.equal(invalid.status, 2);
    assert.equal(invalid.stdout, "");
    assert.doesNotMatch(invalid.stderr, /private-value/);
    assert.deepEqual(await readdir(root), []);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
