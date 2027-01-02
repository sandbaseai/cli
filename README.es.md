<p align="center">
  <h1 align="center">@sandbaseai/cli</h1>
  <p align="center">
    <strong>Conecta Codex o Claude Code a SandBase mediante MCP. Busca modelos y API, consulta precios y sigue tus ejecuciones desde la terminal.</strong>
  </p>
  <p align="center">
    <a href="./README.md">English</a> | <a href="./README.zh-CN.md">中文</a> | <a href="./README.ja.md">日本語</a> | <a href="./README.ko.md">한국어</a> | Español | <a href="./README.fr.md">Français</a> | <a href="./README.de.md">Deutsch</a> | <a href="./README.pt-BR.md">Português</a>
  </p>
  <p align="center">
    <a href="https://github.com/sandbaseai/cli/releases/latest"><img alt="Versión de GitHub" src="https://img.shields.io/github/v/release/sandbaseai/cli"></a>
    <a href="https://github.com/sandbaseai/cli/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/sandbaseai/cli/actions/workflows/ci.yml/badge.svg"></a>
    <a href="https://registry.modelcontextprotocol.io/v0.1/servers?search=io.github.sandbaseai%2Fcli"><img alt="Registro MCP oficial" src="https://img.shields.io/badge/MCP%20Registry-listed-5a67d8"></a>
    <a href="https://github.com/sandbaseai/cli/blob/main/LICENSE"><img alt="Licencia" src="https://img.shields.io/github/license/sandbaseai/cli"></a>
    <a href="https://github.com/sandbaseai/cli/stargazers"><img alt="GitHub Stars" src="https://img.shields.io/github/stars/sandbaseai/cli?style=social"></a>
  </p>
</p>

<p align="center">
  <img src="https://raw.githubusercontent.com/sandbaseai/cli/main/.github/assets/sandbase-cli-hero.webp" alt="SandBase CLI MCP bridge" width="100%">
</p>

---

SandBase CLI conecta tu agente con más de 8,500 modelos de IA y API mediante [MCP](https://modelcontextprotocol.io).

Compara [modelos con visión y llamadas a herramientas](https://sandbaseai.github.io/cli/catalog/#filters=q=vision+models+tool+calling&sort=input&limit=5) sin instalar nada ni usar una clave de API. El catálogo en inglés los ordena por precio base de los tokens de entrada. Abre **Code examples** para ver cómo usarlos.

Pega esta línea en tu agente y se encarga del resto: lee la Skill, ejecuta `connect` y solo te pide aprobar el inicio de sesión en el navegador:

```
set up https://www.sandbase.ai/SKILL.md
```

Para instalar con npm necesitas **Node.js 20 o posterior**. Comprueba la versión con `node --version`.

macOS / Linux · [Windows PowerShell](https://sandbaseai.github.io/cli/windows/?client=minimax-code#install)

```sh
npm install -g @sandbaseai/cli@latest &&
sandbase --version
```

<details>
<summary>Windows PowerShell · Ver los pasos para configurar MiniMax Code sin instalación global</summary>

La primera vez se puede descargar la CLI. El comando solo muestra los pasos de configuración, sin iniciar sesión ni cambiar los ajustes.

```powershell
npx.cmd -y @sandbaseai/cli@latest catalog --client minimax-code
```

</details>

Guías en inglés para resolver errores de instalación · [Windows PowerShell](https://sandbaseai.github.io/cli/windows/?client=minimax-code#try) · [macOS y Linux](https://sandbaseai.github.io/cli/?client=minimax-code#resume)

O instala la fórmula oficial de Homebrew en macOS o Linux:

```sh
brew install sandbaseai/tap/sandbaseai-cli &&
sandbase --version
```

Desde la v0.3.30, `sandbase catalog` agrupa los clientes por método de configuración. El siguiente comando muestra los pasos para MiniMax Code sin iniciar sesión ni cambiar la configuración.

```sh
sandbase catalog --client minimax-code
```

**[Elegir un cliente](https://sandbaseai.github.io/cli/#connect)** · Ejemplo para MiniMax Code

```sh
sandbase connect --client minimax-code
```

**La configuración automática** puede configurar varios clientes detectados e instalar Skills locales antes de iniciar sesión en el navegador. Para un solo cliente, usa `--client`.

```sh
sandbase connect
```

Autoriza el inicio de sesión en el navegador. Si no se abre, usa el enlace de la terminal en un dispositivo de confianza. Reinicia el cliente y abre una sesión nueva.

## Stack open source de SandBase

- **[SandBase SDK](https://github.com/sandbaseai/sandbase#start-here)** — Ejemplos en Python, TypeScript, Go y HTTP.
- **[SandBase Harness](https://github.com/sandbaseai/sandbase-harness)** — runtime de agentes autohospedado con sesiones persistentes, aislamiento, aprobaciones, auditoría y reproducción.
- **[SandBase Agent Skills](https://github.com/sandbaseai/sandbase-skills)** — Skills instalables para investigación, inteligencia social, marketing y flujos de negocio.

---

## Flujo de agente verificable

Después de conectar, pide a tu agente que siga esta secuencia auditable:

1. Usa `sandbase_discover` para encontrar modelos o API adecuados.
2. Usa `sandbase_inspect` para revisar el esquema de entrada, los precios actuales y los requisitos.
3. Confirma el endpoint, los parámetros y el posible costo antes de llamar a `sandbase_run`.
4. Para tareas asíncronas, consulta `sandbase_run_get` con el `run_id` devuelto.
5. Usa `sandbase_runs` para revisar el estado y el costo registrado de ejecuciones recientes.
6. Usa `sandbase_account` para comprobar el saldo actual.

Empieza, por ejemplo, con una solicitud de descubrimiento no facturable:

> Encuentra modelos de imagen para una ilustración cuadrada de producto. Compara las entradas y los precios actuales de los dos mejores candidatos. No ejecutes ninguno todavía.

El catálogo, los precios, la latencia y la disponibilidad pueden cambiar. Usa la respuesta actual de las herramientas en lugar de valores de ejemplo estáticos.

---

## Clientes compatibles (27 destinos)

<!-- client-catalog -->
Elige un cliente para ver los comandos de configuración. Solo el primer grupo admite la detección automática.

- **Adaptadores de la CLI (19)**  [Codex](https://sandbaseai.github.io/cli/?client=codex#connect) · [Claude Code](https://sandbaseai.github.io/cli/?client=claude-code#connect) · [Cursor](https://sandbaseai.github.io/cli/?client=cursor#connect) · [Windsurf](https://sandbaseai.github.io/cli/?client=windsurf#connect) · [Gemini CLI](https://sandbaseai.github.io/cli/?client=gemini-cli#connect) · [OpenCode](https://sandbaseai.github.io/cli/?client=opencode#connect) · [Hermes](https://sandbaseai.github.io/cli/?client=hermes#connect) · [OpenClaw](https://sandbaseai.github.io/cli/?client=openclaw#connect) · [Cursor CLI](https://sandbaseai.github.io/cli/?client=cursor-cli#connect) · [Warp](https://sandbaseai.github.io/cli/?client=warp#connect) · [Kimi CLI](https://sandbaseai.github.io/cli/?client=kimi-cli#connect) · [MiniMax Code](https://sandbaseai.github.io/cli/?client=minimax-code#connect) · [Rovo CLI](https://sandbaseai.github.io/cli/?client=rovo#connect) · [Qwen Code](https://sandbaseai.github.io/cli/?client=qwen-code#connect) · [Kiro IDE](https://sandbaseai.github.io/cli/?client=kiro#connect) · [Kiro CLI](https://sandbaseai.github.io/cli/?client=kiro-cli#connect) · [Amp](https://sandbaseai.github.io/cli/?client=amp#connect) · [Crush](https://sandbaseai.github.io/cli/?client=crush#connect) · [iFlow CLI (legacy)](https://sandbaseai.github.io/cli/?client=iflow-cli#connect) (Solo para instalaciones existentes)
- **Pegar el prompt generado (5)**  [Antigravity](https://sandbaseai.github.io/cli/?client=antigravity#connect) · [Trae](https://sandbaseai.github.io/cli/?client=trae#connect) · [Qoder](https://sandbaseai.github.io/cli/?client=qoder#connect) · [WorkBuddy](https://sandbaseai.github.io/cli/?client=workbuddy#connect) · [Pi](https://sandbaseai.github.io/cli/?client=pi#connect)
- **Importar la configuración de escritorio (2)**  [Claude Desktop](https://sandbaseai.github.io/cli/?client=claude-desktop#connect) · [Cowork](https://sandbaseai.github.io/cli/?client=cowork#connect)
- **Configurar MCP en un espacio de trabajo compatible (1)**  [ChatGPT](https://sandbaseai.github.io/cli/?client=chatgpt#connect)
<!-- /client-catalog -->

¿Quieres comprobar la compatibilidad antes de iniciar sesión o modificar la configuración local? Ejecuta el catálogo de solo lectura para verificar los clientes compatibles:

```sh
sandbase catalog --json
```

[Comprobar la conexión de MiniMax Code tras configurarlo (en inglés)](https://sandbaseai.github.io/cli/guides/minimax-code/#verify) · [Todas las guías de MCP (en inglés)](https://sandbaseai.github.io/cli/guides/)

```sh
sandbase doctor --client minimax-code
```

[Descargar el archivo y verificar su SHA-256](https://sandbaseai.github.io/cli/#verify-archive) · [GitHub Releases](https://github.com/sandbaseai/cli/releases)

---

## Precios

- Las APIs de datos (búsqueda, redes sociales, scraping, e-commerce, finanzas) incluyen 100 llamadas gratis al día por organización (compartidas entre las APIs elegibles, se reinician a las 00:00 UTC); después se pagan por llamada, al precio que muestra `sandbase inspect`.
- Descubrir, inspeccionar, consultar estado, saldo y subir archivos es gratis.
- Los modelos (LLM, imagen, vídeo, audio) se pagan por llamada o por millón de tokens.

`sandbase inspect <tool>` muestra siempre el precio actual y, en las APIs elegibles, `pricing.free_quota`; `sandbase balance --json` muestra las llamadas gratis que quedan hoy en `free_api_quota`. Los precios pueden cambiar: confía en la respuesta real.

## Comandos

Ejecuta cada comando por separado. Sustituye `codex` por el ID de tu cliente en el catálogo.

| Acción | Comando |
| --- | --- |
| Listar clientes soportados | `sandbase catalog --json` |
| Autorizar + configurar | `sandbase connect --client codex` |
| Comprobar la configuración local y la conexión con SandBase | `sandbase doctor --client codex` |
| Eliminar la entrada de SandBase solo para desconectar el cliente | `sandbase unregister --client codex` |

### Herramientas MCP (disponibles para tu agente después de conectar)

| Herramienta | Propósito |
|-------------|-----------|
| `sandbase_discover` | Buscar entre 8,500+ modelos y API de IA |
| `sandbase_inspect` | Obtener esquema, precios y plantilla |
| `sandbase_run` | Ejecutar un modelo o API |
| `sandbase_run_get` | Consultar estado de tareas asíncronas |
| `sandbase_runs` | Ver llamadas recientes y costos |
| `sandbase_account` | Verificar saldo y las llamadas gratuitas a APIs de datos de hoy (`free_api_quota`) (gratis) |

---

## Seguridad

- **Cero secretos en URLs o argumentos CLI** — OAuth device flow + PKCE
- **Permisos de archivo restringidos** — Credenciales guardadas con `0600`
- **Rollback automático** — Si algo falla, todo se revierte
- **Revocar en cualquier momento** — Un clic en el [Dashboard](https://www.sandbase.ai/console/keys)

---

## Comenzar

```sh
sandbase connect
```

**[Crear cuenta →](https://sandbase.ai)**

Si SandBase te ahorra tiempo de configuración, [dale una estrella al proyecto](https://github.com/sandbaseai/cli). Así será más fácil que otros usuarios de agentes lo descubran.

## Guía práctica

- [Registro MCP oficial](https://registry.modelcontextprotocol.io/v0.1/servers?search=io.github.sandbaseai%2Fcli)

## Licencia

Apache-2.0
