<p align="center">
  <h1 align="center">@sandbaseai/cli</h1>
  <p align="center">
    <strong>MCP で Codex や Claude Code を SandBase に接続。ターミナルからモデルや API を検索し、料金や実行状況を確認できます。</strong>
  </p>
  <p align="center">
    <a href="./README.md">English</a> | <a href="./README.zh-CN.md">中文</a> | 日本語 | <a href="./README.ko.md">한국어</a> | <a href="./README.es.md">Español</a> | <a href="./README.fr.md">Français</a> | <a href="./README.de.md">Deutsch</a> | <a href="./README.pt-BR.md">Português</a>
  </p>
  <p align="center">
    <a href="https://github.com/sandbaseai/cli/releases/latest"><img alt="GitHub Release" src="https://img.shields.io/github/v/release/sandbaseai/cli"></a>
    <a href="https://github.com/sandbaseai/cli/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/sandbaseai/cli/actions/workflows/ci.yml/badge.svg"></a>
    <a href="https://registry.modelcontextprotocol.io/v0.1/servers?search=io.github.sandbaseai%2Fcli"><img alt="公式 MCP Registry" src="https://img.shields.io/badge/MCP%20Registry-listed-5a67d8"></a>
    <a href="https://github.com/sandbaseai/cli/blob/main/LICENSE"><img alt="License" src="https://img.shields.io/github/license/sandbaseai/cli"></a>
    <a href="https://github.com/sandbaseai/cli/stargazers"><img alt="GitHub stars" src="https://img.shields.io/github/stars/sandbaseai/cli?style=social"></a>
  </p>
</p>

<p align="center">
  <img src="https://raw.githubusercontent.com/sandbaseai/cli/main/.github/assets/sandbase-cli-hero.webp" alt="SandBase CLI MCP bridge" width="100%">
</p>

---

SandBase CLI は [MCP](https://modelcontextprotocol.io) を介して、エージェントを 8,500 以上の AI モデルと API に接続します。

インストールや API キーなしで、[画像理解とツール呼び出しに対応したモデル](https://sandbaseai.github.io/cli/catalog/#filters=q=vision+models+tool+calling&sort=input&limit=5)を比較できます。英語のカタログでは入力トークンの基本単価が安い順に表示されます。**Code examples** から実装例を確認できます。

この 1 行をエージェントに渡すと、Skill を読み込み `connect` まで自分で実行します。ブラウザでの承認だけお願いします：

```
set up https://www.sandbase.ai/SKILL.md
```

npm でインストールするには **Node.js 20 以上** が必要です。バージョンの確認には `node --version` を使います。

macOS / Linux · [Windows PowerShell](https://sandbaseai.github.io/cli/windows/?client=minimax-code#install)

```sh
npm install -g @sandbaseai/cli@latest &&
sandbase --version
```

<details>
<summary>Windows PowerShell · グローバルインストールなしで MiniMax Code の設定手順を確認</summary>

初回は CLI がダウンロードされることがあります。設定手順を表示するだけで、ログインや設定の変更は行いません。

```powershell
npx.cmd -y @sandbaseai/cli@latest catalog --client minimax-code
```

</details>

インストール時のトラブルシューティング（英語） · [Windows PowerShell](https://sandbaseai.github.io/cli/windows/?client=minimax-code#try) · [macOS と Linux](https://sandbaseai.github.io/cli/?client=minimax-code#resume)

macOS または Linux では、公式 Homebrew Formula も利用できます：

```sh
brew install sandbaseai/tap/sandbaseai-cli &&
sandbase --version
```

v0.3.30 以降では、`sandbase catalog` で接続方法別にクライアントを一覧表示できます。次のコマンドで、ログインや設定変更をせずに MiniMax Code の接続手順を確認できます。

```sh
sandbase catalog --client minimax-code
```

**[クライアントを1つ選ぶ](https://sandbaseai.github.io/cli/#connect)** · MiniMax Code の例

```sh
sandbase connect --client minimax-code
```

**自動設定**では、検出された複数のクライアントが設定され、ブラウザでのログイン前にローカルに Skill がインストールされる場合があります。1 つだけ設定するには `--client` を使ってください。

```sh
sandbase connect
```

ブラウザでログインを承認します。ブラウザが起動しない場合は、ターミナルに表示されたリンクを信頼できる端末で開いてください。クライアントを再起動し、新しいセッションを開きます。

## SandBase オープンソーススタック

- **[SandBase SDK](https://github.com/sandbaseai/sandbase#start-here)** — Python、TypeScript、Go、HTTP のサンプルコード。
- **[SandBase Harness](https://github.com/sandbaseai/sandbase-harness)** — 永続セッション、サンドボックス分離、承認、監査、リプレイを備えたセルフホスト型エージェントランタイム。
- **[SandBase Agent Skills](https://github.com/sandbaseai/sandbase-skills)** — リサーチ、ソーシャルインテリジェンス、マーケティング、ビジネス向けのインストール可能な Skills。

---

## 検証可能なエージェントワークフロー

接続後、エージェントに次の監査可能な手順を実行させます。

1. `sandbase_discover` でタスクに適したモデルや API を検索します。
2. `sandbase_inspect` で入力スキーマ、現在の料金、実行要件を確認します。
3. `sandbase_run` を呼び出す前に、エンドポイント、パラメータ、想定コストを確認します。
4. 非同期タスクは、返された `run_id` を使って `sandbase_run_get` で追跡します。
5. `sandbase_runs` で最近の実行状態と記録されたコストを確認します。
6. `sandbase_account` で現在のアカウント残高を確認します。

たとえば、課金されない検索リクエストから始めます。

> 正方形の商品イラストに適した画像モデルを探し、上位 2 候補の必須入力と現在の料金を比較してください。まだモデルは実行しないでください。

カタログ、料金、レイテンシ、可用性は変わる可能性があります。固定された例ではなく、現在のセッションで得られたツール応答を使用してください。

---

## 含まれるツール

| カテゴリ | ツール | できること |
|---------|--------|-----------|
| **Web検索** | Google、Exa、Tavily、Scholar | リアルタイムで何でも検索 |
| **SNS** | Twitter/X、YouTube、Reddit、Instagram、TikTok | トレンド監視、投稿取得、分析 |
| **スクレイピング** | Firecrawl、Exa Content | 任意の公開ページからデータ抽出 |
| **AIモデル** | GPT-4o、Claude、Gemini、DeepSeek、Qwen | キー管理なしで任意モデルを実行 |
| **画像生成** | Flux、DALL-E、Ideogram、Recraft | ロゴ、イラスト、モックアップ |
| **動画生成** | Kling、MiniMax、Runway、Luma | ショートクリップ、アニメーション |
| **音声** | ElevenLabs、Whisper | テキスト→音声、音声→テキスト |
| **EC** | Taobao、Amazon | 商品調査、価格比較 |
| **金融** | 株式データ、企業情報 | 市場調査と分析 |

---

## 対応クライアント（27ターゲット）

<!-- client-catalog -->
クライアント名を選ぶと設定コマンドを確認できます。自動検出に対応するのは最初のグループのみです。

- **CLI アダプター (19)**  [Codex](https://sandbaseai.github.io/cli/?client=codex#connect) · [Claude Code](https://sandbaseai.github.io/cli/?client=claude-code#connect) · [Cursor](https://sandbaseai.github.io/cli/?client=cursor#connect) · [Windsurf](https://sandbaseai.github.io/cli/?client=windsurf#connect) · [Gemini CLI](https://sandbaseai.github.io/cli/?client=gemini-cli#connect) · [OpenCode](https://sandbaseai.github.io/cli/?client=opencode#connect) · [Hermes](https://sandbaseai.github.io/cli/?client=hermes#connect) · [OpenClaw](https://sandbaseai.github.io/cli/?client=openclaw#connect) · [Cursor CLI](https://sandbaseai.github.io/cli/?client=cursor-cli#connect) · [Warp](https://sandbaseai.github.io/cli/?client=warp#connect) · [Kimi CLI](https://sandbaseai.github.io/cli/?client=kimi-cli#connect) · [MiniMax Code](https://sandbaseai.github.io/cli/?client=minimax-code#connect) · [Rovo CLI](https://sandbaseai.github.io/cli/?client=rovo#connect) · [Qwen Code](https://sandbaseai.github.io/cli/?client=qwen-code#connect) · [Kiro IDE](https://sandbaseai.github.io/cli/?client=kiro#connect) · [Kiro CLI](https://sandbaseai.github.io/cli/?client=kiro-cli#connect) · [Amp](https://sandbaseai.github.io/cli/?client=amp#connect) · [Crush](https://sandbaseai.github.io/cli/?client=crush#connect) · [iFlow CLI (legacy)](https://sandbaseai.github.io/cli/?client=iflow-cli#connect) (既存のインストールのみ)
- **生成されたプロンプトを貼り付ける (5)**  [Antigravity](https://sandbaseai.github.io/cli/?client=antigravity#connect) · [Trae](https://sandbaseai.github.io/cli/?client=trae#connect) · [Qoder](https://sandbaseai.github.io/cli/?client=qoder#connect) · [WorkBuddy](https://sandbaseai.github.io/cli/?client=workbuddy#connect) · [Pi](https://sandbaseai.github.io/cli/?client=pi#connect)
- **デスクトップ版の設定をインポートする (2)**  [Claude Desktop](https://sandbaseai.github.io/cli/?client=claude-desktop#connect) · [Cowork](https://sandbaseai.github.io/cli/?client=cowork#connect)
- **対応するワークスペースで MCP を設定する (1)**  [ChatGPT](https://sandbaseai.github.io/cli/?client=chatgpt#connect)
<!-- /client-catalog -->

サインインやファイル変更なしで、完全な互換性カタログを確認できます：

```sh
sandbase catalog --json
```

[設定後に MiniMax Code の接続を確認する（英語）](https://sandbaseai.github.io/cli/guides/minimax-code/#verify) · [MCP ガイド一覧（英語）](https://sandbaseai.github.io/cli/guides/)

```sh
sandbase doctor --client minimax-code
```

[アーカイブをダウンロードして SHA-256 を確認する](https://sandbaseai.github.io/cli/#verify-archive) · [GitHub Releases](https://github.com/sandbaseai/cli/releases)

---

## 仕組み

```
┌─────────────────┐         ┌───────────────┐         ┌────────────────────┐
│  あなたのAgent  │  MCP    │ ローカルBridge │  HTTPS  │    SandBase API     │
│  (Cursorなど)   │────────▶│ (オンデマンド) │────────▶│ 8,500+ モデル/API  │
│                 │◀────────│               │◀────────│                    │
└─────────────────┘         └───────────────┘         └────────────────────┘
```

1. `connect`実行 → ブラウザ認証 → 承認
2. APIキーをローカル保存（権限 `0600`）
3. クライアントにMCP設定を自動書き込み
4. エージェントがオンデマンドでツール呼び出し。デーモンなし。

---

## 料金

- データ API（検索、ソーシャル、スクレイピング、EC、金融）は組織ごとに 1 日 100 回まで無料（UTC 基準でリセット、対象 API 全体で共有）。それ以降は 1 回ごとの課金で、料金は `sandbase inspect` で表示されます。
- discover、inspect、実行ステータス、残高、ファイルアップロードは無料。
- モデル（LLM、画像、動画、音声）は 1 回ごと、または 100 万トークンごとの課金。

`sandbase inspect <tool>` は常に現在の価格を表示し、無料枠の対象 API には `pricing.free_quota` が表示されます。今日の残り無料回数は `sandbase balance --json` の `free_api_quota` で確認できます。価格は変わるため、実際のレスポンスを信頼してください。

## コマンド

### CLIコマンド

必要なコマンドだけを個別に実行してください。`codex` は一覧のクライアント ID に置き換えてください。

| 目的 | コマンド |
| --- | --- |
| 対応クライアント一覧 | `sandbase catalog --json` |
| 認証 + 設定 | `sandbase connect --client codex` |
| ローカル設定と SandBase への接続を確認 | `sandbase doctor --client codex` |
| 接続を解除する場合のみ SandBase の設定を削除 | `sandbase unregister --client codex` |

### MCPツール（接続後にエージェントが使用可能）

| ツール | 用途 |
|--------|------|
| `sandbase_discover` | 8,500以上の利用可能なモデルとAPIを検索 |
| `sandbase_inspect` | 入力スキーマ、料金、実行テンプレートを取得 |
| `sandbase_run` | モデルまたはAPIエンドポイントを実行 |
| `sandbase_run_get` | 非同期タスクのステータス/結果をポーリング |
| `sandbase_runs` | 最近のAPI呼び出しとコストを一覧表示 |
| `sandbase_account` | アカウント残高と本日の無料データ API 呼び出し（`free_api_quota`）を確認（無料） |

**エージェントが自動的に従うワークフロー：**

```
discover → inspect → run
```

```
1. sandbase_discover(q: "twitter search")        → マッチするツールを検索
2. sandbase_inspect(name: "twitter_timeline")    → スキーマ + 料金を取得
3. sandbase_run(name: "twitter_timeline", ...)   → 実行してデータを返す
```

---

## セキュリティ

- **URLやCLI引数にシークレットなし** — OAuth device flow + PKCE
- **制限されたファイル権限** — 認証情報は `0600` で保存
- **所有権を認識した更新** — 既存の JSONC コメントとユーザー管理の MCP エントリを保持
- **正確なロールバック** — 失敗時や `unregister` 実行時には、SandBase が作成した設定だけを削除
- **いつでも取り消し** — [SandBase Dashboard](https://www.sandbase.ai/console/keys)でワンクリック

---

## 始めよう

```sh
sandbase connect
```

そして、エージェントに今までできなかったことを頼んでみてください。

**[アカウント作成 →](https://sandbase.ai)**

SandBase でセットアップ時間を短縮できたら、[リポジトリに Star を付けてください](https://github.com/sandbaseai/cli)。より多くのエージェントユーザーがこのプロジェクトを見つけやすくなります。

---

## リンク

- [SandBase プラットフォーム](https://sandbase.ai)
- [ドキュメント](https://www.sandbase.ai/docs/ja/)
- [公式 MCP Registry](https://registry.modelcontextprotocol.io/v0.1/servers?search=io.github.sandbaseai%2Fcli)
- [npm パッケージ](https://www.npmjs.com/package/@sandbaseai/cli)
- [ダッシュボード](https://www.sandbase.ai/console)

## ライセンス

Apache-2.0
