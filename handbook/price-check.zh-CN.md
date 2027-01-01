# 调用前核对 API 价格、免费额度与计费错误

[English](price-check.md) · [项目首页](../README.zh-CN.md)

只想查看参数？打开 [Exa Search 目录快照](https://sandbaseai.github.io/cli/zh/catalog/#filters=q=exa%2Fsearch)，无需安装或登录。快照中的价格仅供参考。

以下命令需要 Node.js 20 或更高版本。首次运行 npx 可能下载 CLI，无需全局安装。PowerShell 如果拦截脚本，请用 `npx.cmd`。已[全局安装 CLI](https://sandbaseai.github.io/cli/zh/#install) 时，可以将 `npx -y @sandbaseai/cli@latest` 换成 `sandbase`。

已登录可直接查价。首次使用时任选一种授权方式。

- **只用终端**　设置 `SANDBASE_API_KEY`（[Bash 或 Zsh](https://sandbaseai.github.io/cli/zh/api-key/?model=exa%2Fsearch#shell) · [PowerShell](https://sandbaseai.github.io/cli/zh/api-key/?model=exa%2Fsearch#powershell)），无需配置 MCP 客户端。
- **同时接入 AI 助手**　[选择一个客户端并通过浏览器授权](first-client.zh-CN.md)。

多账号用户可在下方 CLI 命令末尾加上 `--client codex`，将 `codex` 换成已授权的客户端 ID。非空的 `SANDBASE_API_KEY` 仍然优先。查价不会执行网页搜索。

## 从搜索词找到可复用的 ID

```sh
npx -y @sandbaseai/cli@latest search "web search" --vendor exa -t api -l 3
npx -y @sandbaseai/cli@latest inspect exa/search --json
npx -y @sandbaseai/cli@latest balance --json
```

第一条列出候选项。已知完整 ID 时可以跳过。第二条查看接口，第三条查看当前组织额度。搜索关键词可变，保存到配置中的应是完整 ID。

| 先看哪里 | 如何判断 |
|---|---|
| `inputSchema.required` | Exa Search 要求 `query`。只检查接口时无需填搜索内容。 |
| `pricing.base_price` | 核对计费单位。每次调用的单价与每百万 token 的价格不能直接比较。 |
| `pricing.free_quota` | 确认这个 API 是否适用共享额度。没有标记时，按标价做预算。 |
| `free_api_quota.remaining` | 只说明组织剩余次数，其他成员也可能使用。 |

例如，若每次单价为 0.01 美元，计划执行 200 次，完全按标价估算为 2 美元。这是假设单价。按 token 计费的模型请用[文本费用计算器](https://sandbaseai.github.io/cli/zh/text-cost/)。

## 30 分钟会议录音转文字要多少钱？

登录后，运行下面的命令查看当前价格和输入要求。无需上传录音。

```sh
npx -y @sandbaseai/cli@latest inspect cohere/transcribe --json
```

以 `cohere/transcribe` 的目录快照为例，音频时长向上取整到秒，每小时 0.25 美元。能读取时长时，30 分钟的估算为 `1800 × 0.25 ÷ 3600 = 0.125` 美元。目录中的 0.004167 美元是参考价，不能直接乘以录音文件数。

如果读不到时长，这版公式用 600 秒代入。批量处理前，先核对实时公式和每段录音的时长。

## 估算一万次文本请求的费用

打开[已填好用量的计算器](https://sandbaseai.github.io/cli/zh/text-cost/?model=alibaba%2Fqwen3.7-flash&input=1000&output=200)，核对单次请求的输入和输出。按每百万 token 输入 0.03 美元、输出 0.13 美元举例，单次费用为 `(1000 × 0.03 + 200 × 0.13) ÷ 1000000 = 0.000056` 美元。一万次相同请求约为 **0.56 美元**。先算单次再乘次数，合并输入可能误触长上下文价格档位。

### 用 Python 复核并比较同系列模型

已有 [sandbase 仓库](https://github.com/sandbaseai/sandbase)时，在仓库根目录直接运行最后两行。Windows 可将 `python3` 换成 `py -3`。下载仓库后可离线估算，无需 API 密钥。

```sh
git clone https://github.com/sandbaseai/sandbase.git
cd sandbase
python3 examples/python/estimate_text.py alibaba/qwen3.7-flash --input 1000 --output 200
python3 examples/python/estimate_text.py --compare qwen --input 1000 --output 200
```

第一条 Python 命令显示单次价格和目录时间，第二条按单次费用排序。若与网页结果不同，先核对目录时间、完整模型 ID 和用量。若提示超过上下文上限，缩短单次输入、减少预留输出或换用更长上下文的模型。

示例按未缓存文本计价。图片、额外推理费用和账户折扣可能影响账单。调用前用 `npx -y @sandbaseai/cli@latest inspect alibaba/qwen3.7-flash` 核对实时价格。

## 任务中断后如何查看结果？

先查看最近的任务，避免重复提交。将第二条命令中的 `RUN_ID` 换成目标任务的 ID，继续等待结果。

```sh
npx -y @sandbaseai/cli@latest runs list
npx -y @sandbaseai/cli@latest runs get RUN_ID -w
```

## 出错后先停在哪一步

- **401**　按[密钥排障指南](https://sandbaseai.github.io/cli/zh/api-key/)检查当前终端的授权来源，切勿公开完整请求头。
- **402**　确认调用的完整 ID、组织和额度。免费聊天模型要保留 `:free`，数据 API 使用另一套共享额度规则。见[免费模型排障](https://sandbaseai.github.io/cli/zh/free-models/#http-402)。
- **Coming soon**　暂时只有目录记录。回到[搜索指南](https://sandbaseai.github.io/cli/zh/search/#coming-soon)选择当前可用的替代项。

仍无法定位时，按[支持指南](../SUPPORT.md)记录 CLI 版本、UTC 时间、请求 ID 和已脱敏的错误。无需为了复现而重复发起付费请求。
