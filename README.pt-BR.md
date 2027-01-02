<p align="center">
  <h1 align="center">@sandbaseai/cli</h1>
  <p align="center">
    <strong>Conecte o Codex ou o Claude Code ao SandBase via MCP. Busque modelos e APIs, consulte preços e acompanhe as execuções pelo terminal.</strong>
  </p>
  <p align="center">
    <a href="./README.md">English</a> | <a href="./README.zh-CN.md">中文</a> | <a href="./README.ja.md">日本語</a> | <a href="./README.ko.md">한국어</a> | <a href="./README.es.md">Español</a> | <a href="./README.fr.md">Français</a> | <a href="./README.de.md">Deutsch</a> | Português
  </p>
  <p align="center">
    <a href="https://github.com/sandbaseai/cli/releases/latest"><img alt="Versão do GitHub" src="https://img.shields.io/github/v/release/sandbaseai/cli"></a>
    <a href="https://github.com/sandbaseai/cli/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/sandbaseai/cli/actions/workflows/ci.yml/badge.svg"></a>
    <a href="https://registry.modelcontextprotocol.io/v0.1/servers?search=io.github.sandbaseai%2Fcli"><img alt="Registro MCP oficial" src="https://img.shields.io/badge/MCP%20Registry-listed-5a67d8"></a>
    <a href="https://github.com/sandbaseai/cli/blob/main/LICENSE"><img alt="Licença" src="https://img.shields.io/github/license/sandbaseai/cli"></a>
    <a href="https://github.com/sandbaseai/cli/stargazers"><img alt="GitHub Stars" src="https://img.shields.io/github/stars/sandbaseai/cli?style=social"></a>
  </p>
</p>

<p align="center">
  <img src="https://raw.githubusercontent.com/sandbaseai/cli/main/.github/assets/sandbase-cli-hero.webp" alt="SandBase CLI MCP bridge" width="100%">
</p>

---

O SandBase CLI conecta seu agente a mais de 8.500 modelos de IA e APIs via [MCP](https://modelcontextprotocol.io).

Compare [modelos com visão e chamadas de ferramentas](https://sandbaseai.github.io/cli/catalog/#filters=q=vision+models+tool+calling&sort=input&limit=5) sem instalar nada nem usar uma chave de API. O catálogo em inglês mostra primeiro os menores preços básicos por token de entrada. Abra **Code examples** para ver exemplos de uso.

Cole esta linha no seu agente e ele faz o resto: lê a Skill, executa `connect` e só pede que você aprove o login no navegador:

```
set up https://www.sandbase.ai/SKILL.md
```

Para instalar com npm, use **Node.js 20 ou superior**. Confira a versão com `node --version`.

macOS / Linux · [Windows PowerShell](https://sandbaseai.github.io/cli/windows/?client=minimax-code#install)

```sh
npm install -g @sandbaseai/cli@latest &&
sandbase --version
```

<details>
<summary>Windows PowerShell · Ver como configurar o MiniMax Code sem instalação global</summary>

Na primeira execução, a CLI pode ser baixada. O comando apenas mostra as etapas de configuração, sem iniciar sessão nem alterar as configurações.

```powershell
npx.cmd -y @sandbaseai/cli@latest catalog --client minimax-code
```

</details>

Guias em inglês para corrigir erros de instalação · [Windows PowerShell](https://sandbaseai.github.io/cli/windows/?client=minimax-code#try) · [macOS e Linux](https://sandbaseai.github.io/cli/?client=minimax-code#resume)

Ou instale a fórmula oficial do Homebrew no macOS ou Linux:

```sh
brew install sandbaseai/tap/sandbaseai-cli &&
sandbase --version
```

A partir da v0.3.30, `sandbase catalog` agrupa os clientes por método de configuração. O comando abaixo mostra as etapas para o MiniMax Code sem fazer login nem alterar a configuração.

```sh
sandbase catalog --client minimax-code
```

**[Escolher um cliente](https://sandbaseai.github.io/cli/#connect)** · Exemplo para MiniMax Code

```sh
sandbase connect --client minimax-code
```

**A configuração automática** pode configurar vários clientes detectados e instalar Skills locais antes do login no navegador. Para configurar apenas um cliente, use `--client`.

```sh
sandbase connect
```

Autorize o login no navegador. Se ele não abrir, acesse o link exibido no terminal em um dispositivo de confiança. Reinicie o cliente e abra uma nova sessão.

## Stack open source da SandBase

- **[SandBase SDK](https://github.com/sandbaseai/sandbase#start-here)** — Exemplos em Python, TypeScript, Go e HTTP.
- **[SandBase Harness](https://github.com/sandbaseai/sandbase-harness)** — runtime de agentes auto-hospedado com sessões persistentes, isolamento, aprovações, auditoria e replay.
- **[SandBase Agent Skills](https://github.com/sandbaseai/sandbase-skills)** — Skills instaláveis para pesquisa, inteligência social, marketing e fluxos de negócios.

---

## Fluxo de agente verificável

Depois de conectar, peça ao agente para seguir esta sequência auditável:

1. Use `sandbase_discover` para encontrar modelos ou APIs adequados.
2. Use `sandbase_inspect` para revisar o esquema de entrada, os preços atuais e os requisitos.
3. Confirme o endpoint, os parâmetros e o possível custo antes de chamar `sandbase_run`.
4. Para tarefas assíncronas, consulte `sandbase_run_get` com o `run_id` retornado.
5. Use `sandbase_runs` para revisar o status e o custo registrado das execuções recentes.
6. Use `sandbase_account` para verificar o saldo atual.

Comece, por exemplo, com uma solicitação de descoberta não faturável:

> Encontre modelos de imagem adequados para uma ilustração quadrada de produto. Compare as entradas e os preços atuais dos dois melhores candidatos. Não execute nenhum deles ainda.

Catálogo, preços, latência e disponibilidade podem mudar. Use a resposta atual das ferramentas em vez de valores estáticos de exemplo.

---

## Clientes compatíveis (27 destinos)

<!-- client-catalog -->
Selecione um cliente para ver os comandos de configuração. Apenas o primeiro grupo permite detecção automática.

- **Adaptadores da CLI (19)**  [Codex](https://sandbaseai.github.io/cli/?client=codex#connect) · [Claude Code](https://sandbaseai.github.io/cli/?client=claude-code#connect) · [Cursor](https://sandbaseai.github.io/cli/?client=cursor#connect) · [Windsurf](https://sandbaseai.github.io/cli/?client=windsurf#connect) · [Gemini CLI](https://sandbaseai.github.io/cli/?client=gemini-cli#connect) · [OpenCode](https://sandbaseai.github.io/cli/?client=opencode#connect) · [Hermes](https://sandbaseai.github.io/cli/?client=hermes#connect) · [OpenClaw](https://sandbaseai.github.io/cli/?client=openclaw#connect) · [Cursor CLI](https://sandbaseai.github.io/cli/?client=cursor-cli#connect) · [Warp](https://sandbaseai.github.io/cli/?client=warp#connect) · [Kimi CLI](https://sandbaseai.github.io/cli/?client=kimi-cli#connect) · [MiniMax Code](https://sandbaseai.github.io/cli/?client=minimax-code#connect) · [Rovo CLI](https://sandbaseai.github.io/cli/?client=rovo#connect) · [Qwen Code](https://sandbaseai.github.io/cli/?client=qwen-code#connect) · [Kiro IDE](https://sandbaseai.github.io/cli/?client=kiro#connect) · [Kiro CLI](https://sandbaseai.github.io/cli/?client=kiro-cli#connect) · [Amp](https://sandbaseai.github.io/cli/?client=amp#connect) · [Crush](https://sandbaseai.github.io/cli/?client=crush#connect) · [iFlow CLI (legacy)](https://sandbaseai.github.io/cli/?client=iflow-cli#connect) (Somente para instalações existentes)
- **Colar o prompt gerado (5)**  [Antigravity](https://sandbaseai.github.io/cli/?client=antigravity#connect) · [Trae](https://sandbaseai.github.io/cli/?client=trae#connect) · [Qoder](https://sandbaseai.github.io/cli/?client=qoder#connect) · [WorkBuddy](https://sandbaseai.github.io/cli/?client=workbuddy#connect) · [Pi](https://sandbaseai.github.io/cli/?client=pi#connect)
- **Importar a configuração do aplicativo para computador (2)**  [Claude Desktop](https://sandbaseai.github.io/cli/?client=claude-desktop#connect) · [Cowork](https://sandbaseai.github.io/cli/?client=cowork#connect)
- **Configurar o MCP em um espaço de trabalho compatível (1)**  [ChatGPT](https://sandbaseai.github.io/cli/?client=chatgpt#connect)
<!-- /client-catalog -->

Quer verificar a compatibilidade antes de entrar ou alterar a configuração local? Execute o catálogo somente leitura para confirmar os clientes compatíveis:

```sh
sandbase catalog --json
```

[Verificar a conexão do MiniMax Code após a configuração (em inglês)](https://sandbaseai.github.io/cli/guides/minimax-code/#verify) · [Todos os guias de MCP (em inglês)](https://sandbaseai.github.io/cli/guides/)

```sh
sandbase doctor --client minimax-code
```

[Baixar o pacote e verificar o SHA-256](https://sandbaseai.github.io/cli/#verify-archive) · [GitHub Releases](https://github.com/sandbaseai/cli/releases)

---

## Preços

- As APIs de dados (busca, redes sociais, scraping, e-commerce, finanças) incluem 100 chamadas grátis por dia por organização (compartilhadas entre as APIs elegíveis, reiniciadas às 00:00 UTC); depois, são cobradas por chamada, pelo preço exibido em `sandbase inspect`.
- Descobrir, inspecionar, status de execução, saldo e upload de arquivos são gratuitos.
- Modelos (LLM, imagem, vídeo, áudio) são cobrados por chamada ou por milhão de tokens.

`sandbase inspect <tool>` sempre mostra o preço atual e, nas APIs elegíveis, `pricing.free_quota`; `sandbase balance --json` mostra as chamadas grátis restantes do dia em `free_api_quota`. Preços mudam: confie na resposta real.

## Comandos

Execute um comando por vez. Substitua `codex` pelo ID do cliente no catálogo.

| Ação | Comando |
| --- | --- |
| Listar clientes suportados | `sandbase catalog --json` |
| Autorizar + configurar | `sandbase connect --client codex` |
| Verificar a configuração local e a conexão com o SandBase | `sandbase doctor --client codex` |
| Remover a entrada do SandBase apenas para desconectar o cliente | `sandbase unregister --client codex` |

### Ferramentas MCP (disponíveis após conexão)

| Ferramenta | Propósito |
|------------|-----------|
| `sandbase_discover` | Pesquisar entre 8.500+ modelos e APIs |
| `sandbase_inspect` | Obter schema, preços e template |
| `sandbase_run` | Executar um modelo ou API |
| `sandbase_run_get` | Verificar status de tarefas assíncronas |
| `sandbase_runs` | Ver chamadas recentes e custos |
| `sandbase_account` | Verificar saldo e as chamadas gratuitas a APIs de dados de hoje (`free_api_quota`) (grátis) |

---

## Segurança

- **Zero segredos em URLs ou argumentos** — OAuth device flow + PKCE
- **Permissões de arquivo restritas** — Credenciais com `0600`
- **Rollback automático** — Se algo falhar, tudo é revertido
- **Revogar a qualquer momento** — [Dashboard SandBase](https://www.sandbase.ai/console/keys)

---

## Começar

```sh
sandbase connect
```

**[Criar conta →](https://sandbase.ai)**

Se o SandBase economizou seu tempo de configuração, [dê uma estrela ao projeto](https://github.com/sandbaseai/cli). Isso ajuda mais usuários de agentes a encontrá-lo.

## Guia prático

- [Registro MCP oficial](https://registry.modelcontextprotocol.io/v0.1/servers?search=io.github.sandbaseai%2Fcli)

## Licença

Apache-2.0
