# 只给一个 AI 客户端接入 SandBase MCP

[English](first-client.md) · [项目首页](../README.zh-CN.md)

以 Codex 为例，目标是让它能查看 Exa Search 的必填字段，不执行网页搜索。只想看目录时，直接打开[公开快照](https://sandbaseai.github.io/cli/zh/catalog/#filters=q=exa%2Fsearch)，无需安装或登录。

## 预览 Codex 接入步骤

需要 Node.js 20 或更高版本。首次运行 npx 可能下载 CLI。预览无需 API Key，不会登录或修改客户端配置。

```sh
node --version
npx -y @sandbaseai/cli@latest --version
npx -y @sandbaseai/cli@latest catalog --client codex
```

从预览中复制 `connect` 和 `doctor` 命令，保留其中的客户端 ID。预览时可把 `codex` 换成 `"Claude Code"` 等完整名称，或去掉 `--client codex` 查看全部客户端。PowerShell 若拦截 npm 脚本，请按 [Windows 指南](https://sandbaseai.github.io/cli/zh/windows/) 使用 npx.cmd。

### npm 镜像 E404

如果镜像下载 CLI 压缩包时返回 `E404`，且允许使用 npm 官方源，可用下面的命令重试。仅对本次命令生效。

```sh
npx --registry=https://registry.npmjs.org -y @sandbaseai/cli@latest --version
npx --registry=https://registry.npmjs.org -y @sandbaseai/cli@latest catalog --client codex
```

预览输出中的命令不会保留 `--registry`。如果仍需使用官方源，请在每条命令中保留这个选项。PowerShell 若拦截脚本，请将 `npx` 换成 `npx.cmd`。

确认要配置 Codex 后再运行下一条命令。它会写入客户端配置，可能需要浏览器登录。

```sh
npx --registry=https://registry.npmjs.org -y @sandbaseai/cli@latest connect --client codex
```

连接成功后，重启 Codex 并检查连接。

```sh
npx --registry=https://registry.npmjs.org -y @sandbaseai/cli@latest doctor --client codex
```

以上命令无需全局安装。下一步安装时如果同样遇到镜像错误，运行 `npm install -g --registry=https://registry.npmjs.org @sandbaseai/cli@latest`。

## 只配置选中的应用

使用 Codex、Claude Code 或 Cursor 时，可以依次执行预览中的两条 npx 命令完成连接和检查，无需全局安装。其他客户端请按各自的预览提示操作。连接时会写入客户端配置，可能需要在浏览器中授权。

如果希望直接使用 `sandbase` 命令，先全局安装，再从表中选一行执行。

```sh
npm install -g @sandbaseai/cli@latest
```

| 应用 | 连接命令 | 检查命令 |
|---|---|---|
| [Codex](https://sandbaseai.github.io/cli/zh/guides/codex/) | `sandbase connect --client codex` | `sandbase doctor --client codex` |
| [Claude Code](https://sandbaseai.github.io/cli/zh/guides/claude-code/) | `sandbase connect --client claude-code` | `sandbase doctor --client claude-code` |
| [Cursor](https://sandbaseai.github.io/cli/zh/guides/cursor/) | `sandbase connect --client cursor` | `sandbase doctor --client cursor` |

保留 `--client`。省略它会进入自动模式。其他应用见[客户端选择器](https://sandbaseai.github.io/cli/zh/#connect)，部分应用需要手动导入或粘贴提示词。

## 在新会话里验证

重启客户端或打开新会话，发送下面这句话。

> 只使用 sandbase_inspect 查看 exa/search 的价格和必填字段。不要运行搜索，也不要调用 sandbase_run。

查看工具记录，确认调用的是检查工具，结果应包含必填字符串 `query`。若终端检查成功、客户端却看不到工具，先核对当前应用和配置文件所属用户，再看表中的对应指南。无需把密钥发给助手。

[继续查看价格、额度与错误处理](price-check.zh-CN.md)
