<p align="center">
  <h1 align="center">@sandbaseai/cli</h1>
  <p align="center">
    <strong>MCP로 Codex나 Claude Code를 SandBase에 연결하세요. 터미널에서 모델과 API를 검색하고 요금과 실행 상태를 확인할 수 있습니다.</strong>
  </p>
  <p align="center">
    <a href="./README.md">English</a> | <a href="./README.zh-CN.md">中文</a> | <a href="./README.ja.md">日本語</a> | 한국어 | <a href="./README.es.md">Español</a> | <a href="./README.fr.md">Français</a> | <a href="./README.de.md">Deutsch</a> | <a href="./README.pt-BR.md">Português</a>
  </p>
  <p align="center">
    <a href="https://github.com/sandbaseai/cli/releases/latest"><img alt="GitHub 릴리스" src="https://img.shields.io/github/v/release/sandbaseai/cli"></a>
    <a href="https://github.com/sandbaseai/cli/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/sandbaseai/cli/actions/workflows/ci.yml/badge.svg"></a>
    <a href="https://registry.modelcontextprotocol.io/v0.1/servers?search=io.github.sandbaseai%2Fcli"><img alt="공식 MCP Registry" src="https://img.shields.io/badge/MCP%20Registry-listed-5a67d8"></a>
    <a href="https://github.com/sandbaseai/cli/blob/main/LICENSE"><img alt="라이선스" src="https://img.shields.io/github/license/sandbaseai/cli"></a>
    <a href="https://github.com/sandbaseai/cli/stargazers"><img alt="GitHub Stars" src="https://img.shields.io/github/stars/sandbaseai/cli?style=social"></a>
  </p>
</p>

<p align="center">
  <img src="https://raw.githubusercontent.com/sandbaseai/cli/main/.github/assets/sandbase-cli-hero.webp" alt="SandBase CLI MCP bridge" width="100%">
</p>

---

SandBase CLI는 [MCP](https://modelcontextprotocol.io)를 통해 에이전트를 8,500개 이상의 AI 모델과 API에 연결합니다.

설치나 API 키 없이 [이미지 이해와 도구 호출을 모두 지원하는 모델](https://sandbaseai.github.io/cli/catalog/#filters=q=vision+models+tool+calling&sort=input&limit=5)을 비교하세요. 영어 카탈로그에서 입력 토큰 기본 단가가 낮은 순으로 볼 수 있습니다. **Code examples**를 선택하면 호출 예제가 열립니다.

이 한 줄을 에이전트에 붙여넣으면 Skill을 읽고 `connect`까지 직접 실행합니다. 브라우저 로그인만 승인해 주세요:

```
set up https://www.sandbase.ai/SKILL.md
```

npm으로 설치하려면 **Node.js 20 이상**이 필요합니다. 버전 확인 명령은 `node --version`입니다.

macOS / Linux · [Windows PowerShell](https://sandbaseai.github.io/cli/windows/?client=minimax-code#install)

```sh
npm install -g @sandbaseai/cli@latest &&
sandbase --version
```

<details>
<summary>Windows PowerShell · 전역 설치 없이 MiniMax Code 설정 방법 확인</summary>

처음 실행할 때 CLI가 다운로드될 수 있습니다. 이 명령은 설정 방법만 표시하며 로그인하거나 설정을 변경하지 않습니다.

```powershell
npx.cmd -y @sandbaseai/cli@latest catalog --client minimax-code
```

</details>

설치 오류 해결 가이드(영어) · [Windows PowerShell](https://sandbaseai.github.io/cli/windows/?client=minimax-code#try) · [macOS 및 Linux](https://sandbaseai.github.io/cli/?client=minimax-code#resume)

macOS 또는 Linux에서는 공식 Homebrew Formula로 설치할 수도 있습니다.

```sh
brew install sandbaseai/tap/sandbaseai-cli &&
sandbase --version
```

v0.3.30부터 `sandbase catalog`로 설정 방식별 클라이언트 목록을 볼 수 있습니다. 다음 명령으로 로그인하거나 설정을 변경하지 않고 MiniMax Code 연결 절차를 확인하세요.

```sh
sandbase catalog --client minimax-code
```

**[클라이언트 하나 선택](https://sandbaseai.github.io/cli/#connect)** · MiniMax Code 예시

```sh
sandbase connect --client minimax-code
```

**자동 설정**은 감지된 여러 클라이언트를 구성할 수 있으며 브라우저 로그인 전에 로컬에 Skill을 설치할 수 있습니다. 하나만 설정하려면 `--client`를 사용하세요.

```sh
sandbase connect
```

브라우저에서 로그인을 승인하세요. 브라우저가 열리지 않으면 신뢰할 수 있는 기기에서 터미널에 표시된 링크를 여세요. 클라이언트를 다시 시작하고 새 세션을 여세요.

## SandBase 오픈 소스 스택

- **[SandBase SDK](https://github.com/sandbaseai/sandbase#start-here)** — Python, TypeScript, Go 및 HTTP 예제입니다.
- **[SandBase Harness](https://github.com/sandbaseai/sandbase-harness)** — 영구 세션, 샌드박스 격리, 승인, 감사 및 재생을 제공하는 셀프 호스팅 에이전트 런타임입니다.
- **[SandBase Agent Skills](https://github.com/sandbaseai/sandbase-skills)** — 리서치, 소셜 인텔리전스, 마케팅 및 비즈니스 워크플로를 위한 설치형 Skills입니다.

---

## 검증 가능한 에이전트 워크플로

연결 후 에이전트가 다음과 같이 확인 가능한 순서를 따르도록 요청하세요.

1. `sandbase_discover`로 작업에 맞는 모델이나 API를 찾습니다.
2. `sandbase_inspect`로 입력 스키마, 현재 가격, 실행 요구사항을 확인합니다.
3. `sandbase_run`을 호출하기 전에 endpoint, 파라미터, 예상 비용을 확인합니다.
4. 비동기 작업은 반환된 `run_id`로 `sandbase_run_get`을 조회합니다.
5. `sandbase_runs`로 최근 실행 상태와 기록된 비용을 검토합니다.
6. `sandbase_account`로 현재 계정 잔액을 확인합니다.

예를 들어 과금되지 않는 검색 요청부터 시작하세요.

> 정사각형 제품 일러스트에 적합한 이미지 모델을 찾고, 상위 두 후보의 필수 입력과 현재 가격을 비교해 줘. 아직 모델을 실행하지 마.

카탈로그, 가격, 지연 시간, 가용성은 바뀔 수 있습니다. 고정된 예시 값 대신 현재 세션의 도구 응답을 사용하세요.

---

## 지원 클라이언트 (27개 대상)

<!-- client-catalog -->
클라이언트 이름을 선택하면 설정 명령을 볼 수 있습니다. 첫 번째 그룹만 자동 감지를 지원합니다.

- **CLI 어댑터 (19)**  [Codex](https://sandbaseai.github.io/cli/?client=codex#connect) · [Claude Code](https://sandbaseai.github.io/cli/?client=claude-code#connect) · [Cursor](https://sandbaseai.github.io/cli/?client=cursor#connect) · [Windsurf](https://sandbaseai.github.io/cli/?client=windsurf#connect) · [Gemini CLI](https://sandbaseai.github.io/cli/?client=gemini-cli#connect) · [OpenCode](https://sandbaseai.github.io/cli/?client=opencode#connect) · [Hermes](https://sandbaseai.github.io/cli/?client=hermes#connect) · [OpenClaw](https://sandbaseai.github.io/cli/?client=openclaw#connect) · [Cursor CLI](https://sandbaseai.github.io/cli/?client=cursor-cli#connect) · [Warp](https://sandbaseai.github.io/cli/?client=warp#connect) · [Kimi CLI](https://sandbaseai.github.io/cli/?client=kimi-cli#connect) · [MiniMax Code](https://sandbaseai.github.io/cli/?client=minimax-code#connect) · [Rovo CLI](https://sandbaseai.github.io/cli/?client=rovo#connect) · [Qwen Code](https://sandbaseai.github.io/cli/?client=qwen-code#connect) · [Kiro IDE](https://sandbaseai.github.io/cli/?client=kiro#connect) · [Kiro CLI](https://sandbaseai.github.io/cli/?client=kiro-cli#connect) · [Amp](https://sandbaseai.github.io/cli/?client=amp#connect) · [Crush](https://sandbaseai.github.io/cli/?client=crush#connect) · [iFlow CLI (legacy)](https://sandbaseai.github.io/cli/?client=iflow-cli#connect) (기존 설치만 지원)
- **생성된 프롬프트 붙여넣기 (5)**  [Antigravity](https://sandbaseai.github.io/cli/?client=antigravity#connect) · [Trae](https://sandbaseai.github.io/cli/?client=trae#connect) · [Qoder](https://sandbaseai.github.io/cli/?client=qoder#connect) · [WorkBuddy](https://sandbaseai.github.io/cli/?client=workbuddy#connect) · [Pi](https://sandbaseai.github.io/cli/?client=pi#connect)
- **데스크톱 설정 가져오기 (2)**  [Claude Desktop](https://sandbaseai.github.io/cli/?client=claude-desktop#connect) · [Cowork](https://sandbaseai.github.io/cli/?client=cowork#connect)
- **지원되는 워크스페이스에서 MCP 설정 (1)**  [ChatGPT](https://sandbaseai.github.io/cli/?client=chatgpt#connect)
<!-- /client-catalog -->

로그인하거나 로컬 설정을 변경하지 않고 먼저 호환성만 확인하려면 읽기 전용 카탈로그 명령으로 현재 지원되는 클라이언트를 확인하세요:

```sh
sandbase catalog --json
```

[설정 후 MiniMax Code 연결 확인하기(영어)](https://sandbaseai.github.io/cli/guides/minimax-code/#verify) · [전체 MCP 가이드(영어)](https://sandbaseai.github.io/cli/guides/)

```sh
sandbase doctor --client minimax-code
```

[설치 파일 다운로드 및 SHA-256 검증](https://sandbaseai.github.io/cli/#verify-archive) · [GitHub Releases](https://github.com/sandbaseai/cli/releases)

---

## 가격

- 데이터 API(검색, 소셜, 스크래핑, 커머스, 금융)는 조직당 하루 100회 무료(UTC 기준 초기화, 대상 API 전체 공유)이며, 이후에는 호출당 과금됩니다. 가격은 `sandbase inspect`에 표시됩니다.
- discover, inspect, 실행 상태, 잔액, 파일 업로드는 무료입니다.
- 모델(LLM, 이미지, 비디오, 오디오)은 호출당 또는 100만 토큰당 과금됩니다.

`sandbase inspect <tool>`은 현재 가격을 보여 주며, 무료 한도 대상 API에는 `pricing.free_quota`가 표시됩니다. 오늘 남은 무료 호출 수는 `sandbase balance --json`의 `free_api_quota`에서 확인할 수 있습니다. 가격은 변경될 수 있으니 실제 응답을 기준으로 하세요.

## 명령어

### CLI 명령어

필요한 명령만 하나씩 실행하세요. `codex`를 목록에 있는 클라이언트 ID로 바꾸세요.

| 작업 | 명령어 |
| --- | --- |
| 지원 클라이언트 목록 | `sandbase catalog --json` |
| 인증 + 설정 | `sandbase connect --client codex` |
| 로컬 설정 및 SandBase 연결 확인 | `sandbase doctor --client codex` |
| 연결을 해제할 때만 SandBase 항목 삭제 | `sandbase unregister --client codex` |

### MCP 도구 (연결 후 에이전트가 사용)

| 도구 | 용도 |
|------|------|
| `sandbase_discover` | 8,500+ AI 모델 및 API 검색 |
| `sandbase_inspect` | 입력 스키마, 가격, 실행 템플릿 확인 |
| `sandbase_run` | 모델 또는 API 실행 |
| `sandbase_run_get` | 비동기 작업 상태/결과 조회 |
| `sandbase_runs` | 최근 API 호출 및 비용 확인 |
| `sandbase_account` | 계정 잔액과 오늘의 무료 데이터 API 호출(`free_api_quota`) 확인 (무료) |

---

## 보안

- **URL이나 CLI 인수에 시크릿 없음** — OAuth device flow + PKCE
- **제한된 파일 권한** — 인증 정보 `0600`으로 저장
- **자동 롤백** — 실패 시 모든 것이 깨끗하게 복원
- **언제든 취소** — [SandBase Dashboard](https://www.sandbase.ai/console/keys)에서 원클릭

---

## 시작하기

```sh
sandbase connect
```

**[계정 만들기 →](https://sandbase.ai)**

SandBase로 설정 시간을 절약했다면 [프로젝트에 Star를 남겨 주세요](https://github.com/sandbaseai/cli). 더 많은 에이전트 사용자가 프로젝트를 발견하는 데 도움이 됩니다.

## 실전 가이드

- [SandBase 문서](https://www.sandbase.ai/docs/ko/)
- [공식 MCP Registry](https://registry.modelcontextprotocol.io/v0.1/servers?search=io.github.sandbaseai%2Fcli)

## 라이선스

Apache-2.0
