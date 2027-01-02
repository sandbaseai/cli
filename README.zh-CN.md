<h1 align="center">SandBase CLI 与 MCP 服务器</h1>

<p align="center">
  <strong>用 @sandbaseai/cli 连接 27 个 AI 客户端，搜索 8,500+ 个模型与 API，查看参数、价格和运行结果。</strong>
</p>
<p align="center">
  <a href="./README.md">English</a> | 中文 | <a href="./README.ja.md">日本語</a> | <a href="./README.ko.md">한국어</a> | <a href="./README.es.md">Español</a> | <a href="./README.fr.md">Français</a> | <a href="./README.de.md">Deutsch</a> | <a href="./README.pt-BR.md">Português</a>
</p>
<p align="center">
  <a href="https://github.com/sandbaseai/cli/releases/latest"><img alt="GitHub Release" src="https://img.shields.io/github/v/release/sandbaseai/cli"></a>
  <a href="https://github.com/sandbaseai/cli/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/sandbaseai/cli/actions/workflows/ci.yml/badge.svg"></a>
  <a href="https://registry.modelcontextprotocol.io/v0.1/servers?search=io.github.sandbaseai%2Fcli"><img alt="官方 MCP Registry" src="https://img.shields.io/badge/MCP%20Registry-%E5%B7%B2%E6%94%B6%E5%BD%95-5a67d8"></a>
  <a href="https://tensorblock.co/mcp/servers/github-sandbaseai-cli-c4e113db"><img alt="TensorBlock MCP Index 已收录" src="https://mcp-index.tensorblock.co/v1/servers/github-sandbaseai-cli-c4e113db/badge.svg"></a>
  <a href="https://github.com/sandbaseai/cli/blob/main/LICENSE"><img alt="开源许可" src="https://img.shields.io/github/license/sandbaseai/cli"></a>
  <a href="https://github.com/sandbaseai/cli/stargazers"><img alt="GitHub Stars" src="https://img.shields.io/github/stars/sandbaseai/cli?style=social"></a>
</p>

<p align="center">
  <a href="https://sandbaseai.github.io/cli/zh/#install">安装 CLI</a> ·
  <a href="https://sandbaseai.github.io/cli/zh/guides/">连接 MCP 工具</a> ·
  <a href="https://github.com/sandbaseai/cli/blob/main/README.zh-CN.md#将编程助手接入-sandbase-模型">配置模型</a> ·
  <a href="https://sandbaseai.github.io/cli/zh/catalog/">免登录搜索</a>
</p>

<p align="center">
  <img src="https://raw.githubusercontent.com/sandbaseai/cli/main/.github/assets/sandbase-cli-hero.webp" alt="SandBase CLI 安全连接 AI 客户端与模型、API、媒体、数据和沙箱" width="100%">
</p>

---

## 从这里开始

[单客户端接入](https://github.com/sandbaseai/cli/blob/main/handbook/first-client.zh-CN.md) · [查价与排障](https://github.com/sandbaseai/cli/blob/main/handbook/price-check.zh-CN.md) · [媒体模型选型](https://github.com/sandbaseai/sandbase/blob/main/docs/guides/media-selection.zh-CN.md) · [语义检索](https://github.com/sandbaseai/sandbase/blob/main/docs/guides/semantic-search.zh-CN.md)

CLI v0.3.53 起，运行 `sandbase docs --zh` 可在终端列出中文指南链接。无需登录，不会打开浏览器。

配置 MCP 前，可运行 `sandbase help mcp`（CLI v0.3.54 起）查看客户端预览命令和[接入指南](https://sandbaseai.github.io/cli/zh/guides/)。

**免费试用** · 使用 [DeepSeek 免费模型](https://sandbaseai.github.io/cli/zh/free-models/) 时，请保留模型 ID 末尾的 `:free`。使用数据 API 前，可[查看哪些接口共享组织的免费额度](https://sandbaseai.github.io/cli/zh/api-quota/)。

<details>
<summary>无需安装的目录示例</summary>

无需密钥即可[搜索目录](https://sandbaseai.github.io/cli/zh/catalog/)。下面的示例不会发起模型或 API 调用。

- [比较 Qwen 费用](https://sandbaseai.github.io/cli/zh/text-cost/?model=alibaba%2Fqwen3.7-flash&input=32000&output=1000#compare&filter=qwen)。把输入从 32,000 改为 31,999 个 token，查看跨档后的估算费用。
- [筛选支持视觉和函数调用的模型](https://sandbaseai.github.io/cli/zh/catalog/#filters=q=%E8%A7%86%E8%A7%89+%E5%87%BD%E6%95%B0%E8%B0%83%E7%94%A8&sort=input&limit=5)。按输入基础单价查看前 5 个结果，点击「调用示例」查看代码。
- [查看 Exa Search 的必填参数](https://sandbaseai.github.io/cli/zh/catalog/#filters=q=exa%2Fsearch)。展开「参数类型与查价命令」，点击「加载参数类型和限制」，确认 `query` 是必填字符串。

登录后可用 `sandbase inspect exa/search` 查实时价格，不会执行搜索。 [CLI 查价指南](https://sandbaseai.github.io/cli/zh/search/)

</details>

本地安装需要 **Node.js 20 或更新版本**。先用 `node --version` 检查版本。CLI / MCP 用于把 SandBase 接入本地 AI 工具，也可以直接在终端发现和调用 API。

- **客户端安装与排错** [Codex](https://sandbaseai.github.io/cli/zh/guides/codex/) · [Claude Code](https://sandbaseai.github.io/cli/zh/guides/claude-code/) · [Cursor](https://sandbaseai.github.io/cli/zh/guides/cursor/) · [Gemini CLI](https://sandbaseai.github.io/cli/zh/guides/gemini-cli/) · [MiniMax Code](https://sandbaseai.github.io/cli/zh/guides/minimax-code/) · [排查密钥错误与 HTTP 401](https://sandbaseai.github.io/cli/zh/api-key/)
- **平台使用、API 调用、Agent 接入**：[快速入门](https://www.sandbase.ai/docs/zh-CN/getting-started/quickstart)。
- **Python、TypeScript、Go 与 HTTP 示例**：[SandBase SDK 与目录仓库](https://github.com/sandbaseai/sandbase)。
- **可复用工作流与网页工具**：[Skills](https://www.sandbase.ai/skills) · [Tools](https://www.sandbase.ai/tools)。

通过 [Model Context Protocol](https://modelcontextprotocol.io) 将 AI 助手连接到 SandBase 的模型和数据 API。一套连接即可搜索网页、处理社媒数据和生成媒体，无需分别注册上游服务。

## 安装与连接

把这一行发给你的 agent，它会自己读取 Skill、运行 `connect`，只需你在浏览器里确认一次登录：

```
set up https://www.sandbase.ai/SKILL.md
```

**[查看 Codex 接入预览命令](https://sandbaseai.github.io/cli/zh/?client=codex&runner=npx#client-preview)**，或在终端用 Node.js 20+ 运行下方命令。首次运行可能下载 CLI，无需全局安装，不会登录或修改配置。

```sh
npx -y @sandbaseai/cli@latest catalog --client codex
```

<details>
<summary>Windows PowerShell · 无需全局安装，预览 Codex 接入</summary>

```powershell
npx.cmd -y @sandbaseai/cli@latest catalog --client codex
```

如果 PowerShell 拦截了 `npx.ps1`，请使用 `npx.cmd`。[检查 Node.js 和安装权限](https://sandbaseai.github.io/cli/zh/windows/?client=codex#try)

</details>

使用其他客户端时，把 `codex` 换成完整名称，例如 `"Claude Code"`。连接时请复制预览中的命令，其中已填好客户端 ID。 [npm 镜像报 E404？](https://github.com/sandbaseai/cli/blob/main/handbook/first-client.zh-CN.md#npm-镜像-e404)

如需全局安装，选择 npm 或 Homebrew 即可。

macOS / Linux · [Windows PowerShell](https://sandbaseai.github.io/cli/zh/windows/?client=codex#install)

```sh
npm install -g @sandbaseai/cli@latest &&
sandbase --version
```

如果镜像下载 CLI 压缩包时返回 `E404`，且允许使用 npm 官方源，可运行 `npm install -g --registry=https://registry.npmjs.org @sandbaseai/cli@latest` 临时切换来源，成功后运行 `sandbase --version`。

macOS 或 Linux 用户也可以使用 Homebrew。

```sh
brew install sandbaseai/tap/sandbaseai-cli &&
sandbase --version
```

运行 `sandbase catalog` 按接入方式查看客户端。使用 v0.3.30 或更高版本，可先预览 MiniMax Code 的接入步骤，无需登录，也不会修改配置。旧版或自动化脚本可用 `sandbase catalog --json`。

```sh
sandbase catalog --client minimax-code
```

**[选择一个客户端](https://sandbaseai.github.io/cli/zh/#connect)** · 以 MiniMax Code 为例

```sh
sandbase connect --client minimax-code
```

**自动接入**可能配置多个已检测到的客户端，并在浏览器登录前安装本地 Skill。只想接入一个客户端时，请用上面的 `--client` 命令。

CLI v0.3.52 起，可先用 `sandbase connect --dry-run` 查看候选客户端。它会运行客户端检测命令，不登录、不安装 Skill，也不写入 SandBase 配置。

```sh
sandbase connect
```

在浏览器中确认登录。如果浏览器没有自动打开，可在可信设备上打开终端显示的授权链接。重启客户端并新建会话，加载 SandBase 工具。

Homebrew 版本可能滞后。MiniMax Code 需要 v0.3.15 或更高版本，安装前请用 `brew info sandbaseai/tap/sandbaseai-cli` 核对。

[GitHub 下载超时、npm E404 或权限不足时的安装方法（macOS 和 Linux）](https://sandbaseai.github.io/cli/zh/#resume) · [Windows PowerShell 安装与权限排障](https://sandbaseai.github.io/cli/zh/windows/)。

[调用前查看 API 价格](https://sandbaseai.github.io/cli/zh/#inspect)，也可[不使用密钥离线浏览目录](https://github.com/sandbaseai/sandbase/blob/main/docs/guides/offline-catalog.zh-CN.md)。

<p align="center">
  <a href="https://static.sandbase.ai/blog/screenshots/sandbase-cli-mcp-bridge-25-ai-clients/catalog-audit-5eea5978a1ed.webp"><img src="https://static.sandbase.ai/blog/screenshots/sandbase-cli-mcp-bridge-25-ai-clients/catalog-audit-5eea5978a1ed.webp" alt="SandBase CLI 只读目录审计显示 26 个客户端目标" width="49%"></a>
  <a href="https://static.sandbase.ai/blog/screenshots/sandbase-cli-mcp-bridge-25-ai-clients/doctor-readback-3c86ac73e463.webp"><img src="https://static.sandbase.ai/blog/screenshots/sandbase-cli-mcp-bridge-25-ai-clients/doctor-readback-3c86ac73e463.webp" alt="SandBase CLI doctor 对空白隔离配置按预期安全失败" width="49%"></a>
</p>
<p align="center"><sub>证据：不写配置的目录审计，以及针对空白隔离配置的受限 doctor 检查。</sub></p>

[下载并校验安装包的 SHA-256](https://sandbaseai.github.io/cli/zh/#verify-archive) · [GitHub Releases](https://github.com/sandbaseai/cli/releases)

项目已进入[官方 MCP Registry](https://registry.modelcontextprotocol.io/v0.1/servers?search=io.github.sandbaseai%2Fcli)，并被[中国独立开发者项目（程序员版）](https://github.com/1c7/chinese-independent-developer/blob/master/.github/pages/README-Programmer-Edition.md#sandbase---github)独立收录。

查看[中文项目页](https://sandbaseai.github.io/cli/zh/)和[Claude Code 接入指南](https://www.sandbase.ai/zh-CN/guides/mcp-claude)。如果 SandBase CLI 对你有帮助，请[给仓库一个 Star](https://github.com/sandbaseai/cli)，让更多开发者发现它。

## SandBase 开源技术栈

- **[SandBase Harness](https://github.com/sandbaseai/sandbase-harness)** — 自托管 Agent Runtime，提供持久会话、沙箱隔离、审批、审计与回放。
- **[SandBase Agent Skills](https://github.com/sandbaseai/sandbase-skills)** — 可安装 Skills，覆盖研究、社交情报、营销和商业工作流。

---

## 一套可验证的 Agent 工作流

连接后，让 Agent 按以下顺序工作，而不是直接猜测模型名称、输入字段或费用：

1. 使用 `sandbase_discover` 按任务或能力搜索候选模型与 API。
2. 使用 `sandbase_inspect` 读取当前输入 Schema、价格和执行要求。
3. 确认模型、参数和可能费用后，再使用 `sandbase_run` 执行。
4. 对异步任务使用 `sandbase_run_get` 查询状态和结果。
5. 使用 `sandbase_runs` 查看最近运行、状态与实际费用。
6. 使用 `sandbase_account` 检查账户余额。

例如，你可以要求：

> 搜索适合生成产品演示图的模型。先比较输入字段和当前价格，只展示候选项，不要执行。

选择模型后再明确要求执行。模型目录、Schema、价格和运行结果都会变化，因此应以工具当次返回的数据为准。不要把示例输出当作实时结果。

---

## 包含什么

| 分类 | 工具 | 能做什么 |
|------|------|----------|
| **网页搜索** | Google、Exa、Tavily、Scholar | 实时搜索任何信息 |
| **社交媒体** | Twitter/X、YouTube、Reddit、Instagram、TikTok、小红书、微博、B站 | 监控趋势、获取帖子、分析内容 |
| **网页抓取** | Firecrawl、Exa Content | 从任何公开网页提取数据 |
| **AI 模型** | GPT、Claude、Gemini、DeepSeek、Qwen、Llama | 调用任何模型，无需自己管 Key |
| **图像生成** | GPT Image、FLUX、Seedream、Ideogram | Logo、插画、原型图 |
| **视频生成** | Kling、MiniMax、Runway、Luma | 短视频、动画 |
| **音频** | ElevenLabs、Whisper | 文字转语音、语音转文字 |
| **电商** | 淘宝、Amazon | 选品调研、价格对比 |
| **金融** | 股票行情、公司信息 | 市场研究与分析 |

---

## 支持的客户端（27 个目标）

<!-- client-catalog -->
点击客户端名称查看对应命令。只有第一组支持自动检测。

- **CLI 适配器 (19)**  [Codex](https://sandbaseai.github.io/cli/zh/?client=codex#connect) · [Claude Code](https://sandbaseai.github.io/cli/zh/?client=claude-code#connect) · [Cursor](https://sandbaseai.github.io/cli/zh/?client=cursor#connect) · [Windsurf](https://sandbaseai.github.io/cli/zh/?client=windsurf#connect) · [Gemini CLI](https://sandbaseai.github.io/cli/zh/?client=gemini-cli#connect) · [OpenCode](https://sandbaseai.github.io/cli/zh/?client=opencode#connect) · [Hermes](https://sandbaseai.github.io/cli/zh/?client=hermes#connect) · [OpenClaw](https://sandbaseai.github.io/cli/zh/?client=openclaw#connect) · [Cursor CLI](https://sandbaseai.github.io/cli/zh/?client=cursor-cli#connect) · [Warp](https://sandbaseai.github.io/cli/zh/?client=warp#connect) · [Kimi CLI](https://sandbaseai.github.io/cli/zh/?client=kimi-cli#connect) · [MiniMax Code](https://sandbaseai.github.io/cli/zh/?client=minimax-code#connect) · [Rovo CLI](https://sandbaseai.github.io/cli/zh/?client=rovo#connect) · [Qwen Code](https://sandbaseai.github.io/cli/zh/?client=qwen-code#connect) · [Kiro IDE](https://sandbaseai.github.io/cli/zh/?client=kiro#connect) · [Kiro CLI](https://sandbaseai.github.io/cli/zh/?client=kiro-cli#connect) · [Amp](https://sandbaseai.github.io/cli/zh/?client=amp#connect) · [Crush](https://sandbaseai.github.io/cli/zh/?client=crush#connect) · [iFlow CLI (legacy)](https://sandbaseai.github.io/cli/zh/?client=iflow-cli#connect) (仅限已有安装)
- **粘贴生成的提示词 (5)**  [Antigravity](https://sandbaseai.github.io/cli/zh/?client=antigravity#connect) · [Trae](https://sandbaseai.github.io/cli/zh/?client=trae#connect) · [Qoder](https://sandbaseai.github.io/cli/zh/?client=qoder#connect) · [WorkBuddy](https://sandbaseai.github.io/cli/zh/?client=workbuddy#connect) · [Pi](https://sandbaseai.github.io/cli/zh/?client=pi#connect)
- **导入桌面端配置 (2)**  [Claude Desktop](https://sandbaseai.github.io/cli/zh/?client=claude-desktop#connect) · [Cowork](https://sandbaseai.github.io/cli/zh/?client=cowork#connect)
- **在支持 MCP 的工作区中配置 (1)**  [ChatGPT](https://sandbaseai.github.io/cli/zh/?client=chatgpt#connect)
<!-- /client-catalog -->

无需登录或修改任何文件，即可预览完整兼容性目录：

```sh
sandbase catalog --json
```

### OpenClaw 快速开始

[OpenClaw 安装与排错](https://sandbaseai.github.io/cli/zh/guides/openclaw/)

直接指定 OpenClaw，并在使用前让 CLI 回读验证由 SandBase 管理的 MCP 服务与 Skill：

```sh
sandbase connect --client openclaw
sandbase doctor --client openclaw
```

当 `doctor` 确认凭证、MCP bridge 和 Skill 均已配置后，重启 OpenClaw，
再用自然语言提出一个需要 SandBase 的请求。如果 OpenClaw 中已经存在一个并非
SandBase 管理、但同样名为 `sandbase` 的 MCP 服务，安装器会保持原样，不会覆盖。
以后若要移除由 SandBase 管理的 MCP 条目和本地凭证：

```sh
sandbase unregister --client openclaw
```

OpenClaw 目前没有受支持的 Skill 移除命令，因此 `unregister` 会明确报告这一限制，
并保留已经验证过身份的 SandBase Skill。

### Hermes 快速开始

[Hermes 安装与排错](https://sandbaseai.github.io/cli/zh/guides/hermes/)

SandBase 可以在同一次授权事务中安装由它管理的 Hermes Skill 和本地 MCP 条目：

```sh
sandbase connect --client hermes
sandbase doctor --client hermes
```

`doctor` 会验证所有权明确的本地凭证、MCP 条目与 Skill。随后重启 Hermes，
在新的客户端会话中确认原生发现，再使用 SandBase Skill 或 MCP 工具。如果已经存在
一个并非 SandBase 管理、但同样名为 `sandbase` 的 MCP 条目，安装器会保持原样。
若要只移除由 SandBase 管理的 Hermes 配置、Skill 和本地凭证，同时保留供其他客户端
共用的 bridge：

```sh
sandbase unregister --client hermes
```

该集成已被独立收录于
[Hermes Atlas](https://github.com/ksimback/hermes-ecosystem) 和
[Awesome Hermes Agent](https://github.com/0xNyk/awesome-hermes-agent#integrations--bridges)。

---

## 工作原理

```
┌─────────────────┐         ┌───────────────┐         ┌────────────────────┐
│   你的 Agent    │  MCP    │  本地 Bridge  │  HTTPS  │    SandBase API     │
│  (Cursor 等)    │────────▶│  (按需启动)   │────────▶│ 8,500+ 模型/API    │
│                 │◀────────│               │◀────────│                    │
└─────────────────┘         └───────────────┘         └────────────────────┘
```

1. 运行 `connect` → 浏览器打开授权 → 你点击同意
2. API Key 本地保存（权限 `0600`）
3. 自动为你的客户端写入 MCP 配置
4. Agent 按需调用工具。没有后台进程。

---

## 价格

- 数据 API（搜索、社交、抓取、电商、金融）每个组织每天 100 次免费调用（按 UTC 日重置，所有适用的数据 API 共享），超出后按次计费，价格以 `sandbase inspect` 显示为准。
- discover、inspect、运行状态、余额、文件上传免费，不扣费。
- 模型（LLM、图像、视频、音频）可按次、按百万 token 或按输入参数计费。参见[录音转写与文本费用示例](https://github.com/sandbaseai/cli/blob/main/handbook/price-check.zh-CN.md)。

服务端标记为即将上线的条目会在 `search` 中显示为 Coming soon，`inspect` 会省略运行示例。脚本读取 `inspect --json` 的 `cli` 或 `example_arguments` 前，请先检查是否为 `status: "coming_soon"`。

用 `sandbase inspect <工具名>` 查看当前价格，适用每日免费额度的数据 API 会带有 `pricing.free_quota`；`sandbase balance --json` 的 `free_api_quota` 显示今天剩余的免费次数。价格可能变动，请以实时返回为准。

## 安装、升级与排错

通过 npx 连接后，若终端找不到 `sandbase`，请先[安装 CLI](#安装与连接)。已登录的用户可以直接查询：

```sh
sandbase search "网页搜索" -t api
sandbase inspect sandbase_twitter_web_search_timeline
```

发现和检查不会启动付费任务。确认输入与当前价格后再执行 `sandbase run`。请按安装方式升级：npm 用户重新运行 [npm 安装命令](#安装与连接)；Homebrew 用户运行 `brew update` 后执行 `brew upgrade sandbaseai/tap/sandbaseai-cli`，不要混用两种安装方式。 [升级后仍显示旧版本？](https://sandbaseai.github.io/cli/zh/#upgrade)

升级后运行 `sandbase setup`，再检查客户端连接（以 Codex 为例，运行 `sandbase doctor --client codex`），然后重启 AI 客户端或新开会话。需要登录时由你在浏览器中确认；没有本地 AI 客户端时，可使用 [API Key](https://www.sandbase.ai/console/keys) 配置 `SANDBASE_API_KEY`，直接运行终端命令。异步任务保留 run ID，用 `sandbase runs get -r <run_id> -w` 继续查询，避免重复执行。

## 将编程助手接入 SandBase 模型

在终端或密钥管理器中设置 [工作区密钥](https://www.sandbase.ai/console/keys) `SANDBASE_API_KEY`。已有的 MCP 登录授权仅用于工具。运行 `sandbase llm`，用空格选择一个或多个客户端，回车后搜索模型，查看价格快照和配置文件路径，再逐项确认。

```sh
sandbase llm list --json
sandbase llm opencode --model deepseek/deepseek-v4.1-flash-1214 --default --dry-run
```

- `list` 和 `--dry-run` 支持离线检查。发现配置文件或桌面应用不代表已安装命令行程序。
- 部分客户端支持只添加提供商。例如，运行 `sandbase llm codex --model openai/gpt-5.4-mini --add` 后，使用 `codex --profile sandbase` 启动。用 `--default` 切换默认模型。脚本使用 `--yes` 时，需明确指定 `--add`、`--default` 或 `--undo`。
- `--once` 通过启动参数或临时主目录运行。只在可信项目中启动可信程序。Windows 批处理启动器需使用原生程序或 WSL。
- **可选的计费测试**需指定一个客户端。例如，`sandbase llm codex --test` 会使用已保存的模型发送一次可计费的流式请求。验证本地配置还需重启客户端。
- 用 `sandbase llm codex --undo` 恢复原配置，其他客户端请替换 `codex`。备份默认位于 `~/.sandbase/llm`，请妥善保管。如有冲突或用户修改了含密钥的文件，可能需要手动核对。

支持 Codex、Claude Code、OpenCode、DSH、Gemini CLI、Antigravity、OpenClaw、Hermes、Kilo、Qwen、Crush、Droid、Cline、Aider、Mini-Agent、Continue 和 Goose。Aider、Cline、Mini-Agent 和 Gemini CLI 在持久化配置时会将密钥写入仅当前用户可读写的文件。可选择临时运行以避免长期保存。Continue 需要设置同名密钥，Antigravity 需要按命令提示设置 Gemini 环境变量。超出 JSONC 语法的 JSON5 配置保存时会规范化为 JSON。

## 命令

### CLI 命令

按需逐条执行。使用其他客户端时，将 `codex` 换成列表中的客户端 ID。

| 用途 | 命令 |
| --- | --- |
| 列出所有支持的客户端 | `sandbase catalog --json` |
| 授权 + 配置 | `sandbase connect --client codex` |
| 检查本地配置并向 SandBase 发送一次连通性请求 | `sandbase doctor --client codex` |
| 升级后：刷新本地 bridge 与 Skill，并测试连通性 | `sandbase setup` |
| 仅在断开连接时移除 SandBase 配置 | `sandbase unregister --client codex` |

### Agent 命令（Shell 通道，与 MCP 工具能力一致）

没有 MCP、或 MCP 会话异常时，Agent 可以直接在 Shell 里使用同一套目录。凭据自动复用 `connect` 的浏览器登录结果（也可用 `SANDBASE_API_KEY` 或 `sandbase keys add -k -`）。

#### 只查询参数和价格

看到 `AUTH_REQUIRED`？查实时数据请[连接客户端](https://sandbaseai.github.io/cli/zh/#connect)或[在本机设置密钥](https://sandbaseai.github.io/cli/zh/api-key/#format)。无需登录也可将 `sandbase inspect -n exa/search -j` 粘贴到[网页目录](https://sandbaseai.github.io/cli/zh/catalog/#query)查看快照，或[用 Python 离线查询](https://github.com/sandbaseai/sandbase/blob/main/docs/guides/offline-catalog.zh-CN.md)。下面两条命令不会执行网页搜索。

```sh
sandbase discover -q "网页搜索 exa" -t api -l 3
sandbase inspect exa/search
```

用 `-t` 筛选 `api`、`llm`、`multimodal`、`embedding` 或 `service`。

#### 如何查看今天还剩多少次免费数据 API 调用？

[查询 API 免费资格、剩余次数和重置时间](https://sandbaseai.github.io/cli/zh/api-quota/) · [数据 API 返回 HTTP 503 怎么办？](https://sandbaseai.github.io/cli/zh/api-quota/#http-503)

运行 `sandbase balance` 查看组织剩余次数和重置时间（v0.3.24 起）。[浏览适用额度的 API](https://sandbaseai.github.io/cli/zh/catalog/#filters=q=free+API)。

运行 `sandbase balance --json`，查看 `free_api_quota.remaining`。这个额度由同一组织内适用的数据 API 共享，免费聊天模型另有规则。以下命令只显示剩余次数、每日上限和重置时间，适用于 Bash 和 Zsh。

```sh
sandbase balance --json | node -e '
const data = JSON.parse(require("node:fs").readFileSync(0, "utf8"))
const q = data.free_api_quota
if (q == null) {
  console.error(data.error?.code || "Quota unavailable")
  process.exit(1)
}
console.log({ remaining: q.remaining, daily_limit: q.daily_limit, resets_at: q.resets_at })
'
```

#### 确认价格后再执行

下面是单独的社交帖子搜索示例。先用 `sandbase inspect sandbase_twitter_web_search_timeline` 检查输入和价格。执行以下命令可能消耗额度或余额。

```sh
sandbase run sandbase_twitter_web_search_timeline -i '{"keyword":"AI agents"}'
```

#### 请求中断后如何恢复

请求可能已经送达时，先用 `sandbase runs list` 查看记录，避免重复提交。把 `RUN_ID` 换成原任务 ID。对于 Agent Service 任务，还需加上 `--service SERVICE_ID`。

```sh
sandbase runs get -r RUN_ID -w -o result.json
```

创建异步任务时，可加 `-w -o result.json` 等待并保存结果。只有确认文件可以通过公开链接访问时，才使用 `sandbase upload ./photo.png` 上传图片、音频或视频。

`-j` 输出 JSON；错误格式为 `{"error":{"code","message","hint"}}`，`hint` 给出下一步。退出码：`0` 成功或仍在运行，`1` 失败（含任务失败），`2` 参数错误。

`api.sandbase.ai` 不可达时，MCP bridge 仍会显示工具列表。请检查网络、代理或 VPN，恢复连接后用 `sandbase doctor --client codex` 检查连接，将 `codex` 换成自己的客户端 ID。

### MCP 工具（连接后你的 Agent 可以使用）

| 工具 | 用途 |
|------|------|
| `sandbase_discover` | 搜索全部 8,500+ 可用 AI 模型与 API |
| `sandbase_inspect` | 获取输入参数、定价和调用模板 |
| `sandbase_run` | 执行模型或 API |
| `sandbase_run_get` | 轮询异步任务状态/结果（视频生成等） |
| `sandbase_runs` | 查看最近的 API 调用记录和费用 |
| `sandbase_account` | 查看账户余额和今日免费数据 API 调用次数（`free_api_quota`），免费，不扣费 |

**Agent 自动遵循的调用流程：**

```
discover → inspect → run
```

```
1. sandbase_discover(q: "推特搜索")              → 找到匹配的工具
2. sandbase_inspect(name: "twitter_timeline")    → 获取参数定义 + 定价
3. sandbase_run(name: "twitter_timeline", ...)   → 执行并返回数据
```

---

## 安全性

- **URL 和 CLI 参数中没有任何密钥** — OAuth device flow + PKCE
- **受限文件权限** — 凭据以 `0600` 存储
- **所有权感知更新** — 保留现有 JSONC 注释以及用户自行管理的 MCP 配置项
- **精确回滚** — 失败或执行 `unregister` 时，只移除由 SandBase 创建的配置
- **随时吊销** — [SandBase Dashboard](https://www.sandbase.ai/console/keys) 一键操作

---

## 开始使用

[安装 CLI 并选择客户端](#安装与连接) · **[注册账号 →](https://sandbase.ai)**

如果 SandBase 帮你节省了配置时间，欢迎[为项目点个 Star](https://github.com/sandbaseai/cli)——这会让更多 Agent 用户发现它。

---

## 链接

- [SandBase 平台](https://sandbase.ai)
- [文档](https://www.sandbase.ai/docs/zh-CN/)
- [官方 MCP Registry 收录](https://registry.modelcontextprotocol.io/v0.1/servers?search=io.github.sandbaseai%2Fcli)
- [Glama MCP Connector 收录](https://glama.ai/mcp/connectors/io.github.sandbaseai/cli)
- 客户端接入指南：[Claude Code](https://www.sandbase.ai/zh-CN/guides/mcp-claude) · [Codex](https://www.sandbase.ai/guides/mcp-codex) · [Cursor](https://www.sandbase.ai/guides/mcp-cursor)
- [AIMCP 目录收录](https://www.aimcp.info/zh/g/522d366e-114b-4d90-9f1a-552b4b3a9c86)
- [中国独立开发者项目（程序员版）收录](https://github.com/1c7/chinese-independent-developer/blob/master/.github/pages/README-Programmer-Edition.md#sandbase---github)
- [npm 包](https://www.npmjs.com/package/@sandbaseai/cli)
- [控制台](https://www.sandbase.ai/console)

## 社区与路线图

感谢 [ofri-peretz](https://github.com/sandbaseai/cli/pull/85) 修复无浏览器启动器时的登录问题，感谢 [SaladDay](https://github.com/sandbaseai/cli/pull/86) 添加 MiniMax Code 支持。

接下来将优化首次使用诊断，并核对 npm、MCP Registry 和 Homebrew 的版本一致性。欢迎 [Star 项目](https://github.com/sandbaseai/cli) 或[反馈客户端兼容性问题](https://github.com/sandbaseai/cli/issues/new)。

## 开源协议

Apache-2.0
