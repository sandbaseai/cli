# 调用前核对 API 价格、免费额度与计费错误

[English](price-check.md) · [项目首页](../README.zh-CN.md)

假设要给助手添加网页搜索。先确认接口、参数和预算，再决定是否执行。本文命令不执行搜索。查询实时信息需要[完成授权](first-client.zh-CN.md)。

## 从搜索词找到可复用的 ID

```sh
sandbase search "web search" --vendor exa -t api -l 3
sandbase inspect exa/search --json
sandbase balance --json
```

第一条列出候选项。已知完整 ID 时可以跳过。第二条查看接口，第三条查看当前组织额度。搜索关键词可变，保存到配置中的应是完整 ID。

| 先看哪里 | 如何判断 |
|---|---|
| `inputSchema.required` | Exa Search 要求 `query`。只检查接口时无需填搜索内容。 |
| `pricing.base_price` | 核对计费单位。每次调用的单价与每百万 token 的价格不能直接比较。 |
| `pricing.free_quota` | 确认这个 API 是否适用共享额度。没有标记时，按标价做预算。 |
| `free_api_quota.remaining` | 只说明组织剩余次数，其他成员也可能使用。 |

例如，若每次单价为 0.01 美元，计划执行 200 次，完全按标价估算为 2 美元。这是假设单价。按 token 计费的模型请用[文本费用计算器](https://sandbaseai.github.io/cli/zh/text-cost/)。

## 出错后先停在哪一步

- **401**　按[密钥排障指南](https://sandbaseai.github.io/cli/zh/api-key/)检查当前终端的授权来源，切勿公开完整请求头。
- **402**　确认调用的完整 ID、组织和额度。免费聊天模型要保留 `:free`，数据 API 使用另一套共享额度规则。见[免费模型排障](https://sandbaseai.github.io/cli/zh/free-models/#http-402)。
- **Coming soon**　暂时只有目录记录。回到[搜索指南](https://sandbaseai.github.io/cli/zh/search/#coming-soon)选择当前可用的替代项。

仍无法定位时，按[支持指南](../SUPPORT.md)记录 CLI 版本、UTC 时间、请求 ID 和已脱敏的错误。无需为了复现而重复发起付费请求。
