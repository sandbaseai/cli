<p align="center">
  <h1 align="center">@sandbaseai/cli</h1>
  <p align="center">
    <strong>Verbinde Codex oder Claude Code über MCP mit SandBase. Suche im Terminal nach Modellen und APIs, prüfe Preise und verfolge Aufträge.</strong>
  </p>
  <p align="center">
    <a href="./README.md">English</a> | <a href="./README.zh-CN.md">中文</a> | <a href="./README.ja.md">日本語</a> | <a href="./README.ko.md">한국어</a> | <a href="./README.es.md">Español</a> | <a href="./README.fr.md">Français</a> | Deutsch | <a href="./README.pt-BR.md">Português</a>
  </p>
  <p align="center">
    <a href="https://github.com/sandbaseai/cli/releases/latest"><img alt="GitHub Release" src="https://img.shields.io/github/v/release/sandbaseai/cli"></a>
    <a href="https://github.com/sandbaseai/cli/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/sandbaseai/cli/actions/workflows/ci.yml/badge.svg"></a>
    <a href="https://registry.modelcontextprotocol.io/v0.1/servers?search=io.github.sandbaseai%2Fcli"><img alt="Offizielle MCP Registry" src="https://img.shields.io/badge/MCP%20Registry-listed-5a67d8"></a>
    <a href="https://github.com/sandbaseai/cli/blob/main/LICENSE"><img alt="Lizenz" src="https://img.shields.io/github/license/sandbaseai/cli"></a>
    <a href="https://github.com/sandbaseai/cli/stargazers"><img alt="GitHub Stars" src="https://img.shields.io/github/stars/sandbaseai/cli?style=social"></a>
  </p>
</p>

<p align="center">
  <img src="https://raw.githubusercontent.com/sandbaseai/cli/main/.github/assets/sandbase-cli-hero.webp" alt="SandBase CLI MCP bridge" width="100%">
</p>

---

SandBase CLI verbindet deinen Agenten über [MCP](https://modelcontextprotocol.io) mit über 8.500 KI-Modellen und APIs.

Vergleiche [Modelle mit Bildverständnis und Tool-Aufrufen](https://sandbaseai.github.io/cli/catalog/#filters=q=vision+models+tool+calling&sort=input&limit=5) ohne Installation oder API-Schlüssel. Der englische Katalog sortiert nach dem Basispreis für Eingabetokens. Unter **Code examples** findest du die Aufrufbeispiele.

Füge diese Zeile in deinen Agent ein, er übernimmt den Rest: Er liest die Skill, führt `connect` selbst aus und bittet dich nur, die Anmeldung im Browser zu bestätigen:

```
set up https://www.sandbase.ai/SKILL.md
```

Für die Installation mit npm brauchst du **Node.js 20 oder neuer**. Prüfe die Version mit `node --version`.

macOS / Linux · [Windows PowerShell](https://sandbaseai.github.io/cli/windows/?client=minimax-code#install)

```sh
npm install -g @sandbaseai/cli@latest &&
sandbase --version
```

<details>
<summary>Windows PowerShell · MiniMax Code ohne globale Installation ausprobieren</summary>

Beim ersten Aufruf wird die CLI bei Bedarf heruntergeladen. Der Befehl zeigt nur die Einrichtungsschritte an. Er meldet dich nicht an und ändert keine Einstellungen.

```powershell
npx.cmd -y @sandbaseai/cli@latest catalog --client minimax-code
```

</details>

Hilfe bei Installationsfehlern auf Englisch · [Windows PowerShell](https://sandbaseai.github.io/cli/windows/?client=minimax-code#try) · [macOS und Linux](https://sandbaseai.github.io/cli/?client=minimax-code#resume)

Oder installiere die offizielle Homebrew-Formel unter macOS oder Linux:

```sh
brew install sandbaseai/tap/sandbaseai-cli &&
sandbase --version
```

Ab v0.3.30 zeigt `sandbase catalog` alle Clients nach Einrichtungsmethode an. Mit dem folgenden Befehl siehst du die Schritte für MiniMax Code ohne Anmeldung oder Änderungen an der Konfiguration.

```sh
sandbase catalog --client minimax-code
```

**[Einen Client auswählen](https://sandbaseai.github.io/cli/#connect)** · Beispiel für MiniMax Code

```sh
sandbase connect --client minimax-code
```

**Die automatische Einrichtung** kann mehrere erkannte Clients konfigurieren und vor der Anmeldung im Browser lokale Skills installieren. Für einen einzelnen Client verwende `--client`.

```sh
sandbase connect
```

Bestätige die Anmeldung im Browser. Öffnet sich kein Browser, rufe den Link aus dem Terminal auf einem vertrauenswürdigen Gerät auf. Starte den Client neu und öffne eine neue Sitzung.

## SandBase Open-Source-Stack

- **[SandBase SDK](https://github.com/sandbaseai/sandbase#start-here)** — Beispiele für Python, TypeScript, Go und HTTP.
- **[SandBase Harness](https://github.com/sandbaseai/sandbase-harness)** — selbst gehostete Agent-Runtime mit persistenten Sitzungen, Sandbox-Isolation, Freigaben, Audit und Replay.
- **[SandBase Agent Skills](https://github.com/sandbaseai/sandbase-skills)** — Installierbare Skills für Recherche, Social Intelligence, Marketing und Geschäftsabläufe.

---

## Verifizierbarer Agent-Workflow

Bitte deinen Agenten nach dem Verbinden, diese nachvollziehbare Reihenfolge zu verwenden:

1. Mit `sandbase_discover` passende Modelle oder APIs suchen.
2. Mit `sandbase_inspect` Eingabeschema, aktuelle Preise und Anforderungen prüfen.
3. Endpunkt, Parameter und mögliche Kosten bestätigen, bevor `sandbase_run` ausgeführt wird.
4. Asynchrone Aufrufe mit `sandbase_run_get` und der zurückgegebenen `run_id` verfolgen.
5. Mit `sandbase_runs` Status und erfasste Kosten kürzlich ausgeführter Aufrufe prüfen.
6. Mit `sandbase_account` den aktuellen Kontostand prüfen.

Beginne zum Beispiel mit einer nicht abrechenbaren Suchanfrage:

> Finde Bildmodelle für eine quadratische Produktillustration. Vergleiche Eingaben und aktuelle Preise der zwei besten Kandidaten. Führe noch kein Modell aus.

Katalog, Preise, Latenz und Verfügbarkeit können sich ändern. Verwende daher die aktuelle Tool-Antwort statt statischer Beispielwerte.

---

## Unterstützte Clients (27 Ziele)

<!-- client-catalog -->
Wähle einen Client, um die passenden Befehle zu sehen. Nur die erste Gruppe unterstützt die automatische Erkennung.

- **CLI-Adapter (19)**  [Codex](https://sandbaseai.github.io/cli/?client=codex#connect) · [Claude Code](https://sandbaseai.github.io/cli/?client=claude-code#connect) · [Cursor](https://sandbaseai.github.io/cli/?client=cursor#connect) · [Windsurf](https://sandbaseai.github.io/cli/?client=windsurf#connect) · [Gemini CLI](https://sandbaseai.github.io/cli/?client=gemini-cli#connect) · [OpenCode](https://sandbaseai.github.io/cli/?client=opencode#connect) · [Hermes](https://sandbaseai.github.io/cli/?client=hermes#connect) · [OpenClaw](https://sandbaseai.github.io/cli/?client=openclaw#connect) · [Cursor CLI](https://sandbaseai.github.io/cli/?client=cursor-cli#connect) · [Warp](https://sandbaseai.github.io/cli/?client=warp#connect) · [Kimi CLI](https://sandbaseai.github.io/cli/?client=kimi-cli#connect) · [MiniMax Code](https://sandbaseai.github.io/cli/?client=minimax-code#connect) · [Rovo CLI](https://sandbaseai.github.io/cli/?client=rovo#connect) · [Qwen Code](https://sandbaseai.github.io/cli/?client=qwen-code#connect) · [Kiro IDE](https://sandbaseai.github.io/cli/?client=kiro#connect) · [Kiro CLI](https://sandbaseai.github.io/cli/?client=kiro-cli#connect) · [Amp](https://sandbaseai.github.io/cli/?client=amp#connect) · [Crush](https://sandbaseai.github.io/cli/?client=crush#connect) · [iFlow CLI (legacy)](https://sandbaseai.github.io/cli/?client=iflow-cli#connect) (Nur für bestehende Installationen)
- **Generierten Prompt einfügen (5)**  [Antigravity](https://sandbaseai.github.io/cli/?client=antigravity#connect) · [Trae](https://sandbaseai.github.io/cli/?client=trae#connect) · [Qoder](https://sandbaseai.github.io/cli/?client=qoder#connect) · [WorkBuddy](https://sandbaseai.github.io/cli/?client=workbuddy#connect) · [Pi](https://sandbaseai.github.io/cli/?client=pi#connect)
- **Desktop-Konfiguration importieren (2)**  [Claude Desktop](https://sandbaseai.github.io/cli/?client=claude-desktop#connect) · [Cowork](https://sandbaseai.github.io/cli/?client=cowork#connect)
- **MCP in einem unterstützten Arbeitsbereich einrichten (1)**  [ChatGPT](https://sandbaseai.github.io/cli/?client=chatgpt#connect)
<!-- /client-catalog -->

Möchtest du die Kompatibilität prüfen, bevor du dich anmeldest oder lokale Konfigurationen änderst? Mit dem schreibgeschützten Katalogbefehl kannst du die unterstützten Clients überprüfen:

```sh
sandbase catalog --json
```

[MiniMax Code nach der Einrichtung prüfen (Englisch)](https://sandbaseai.github.io/cli/guides/minimax-code/#verify) · [Alle MCP-Anleitungen (Englisch)](https://sandbaseai.github.io/cli/guides/)

```sh
sandbase doctor --client minimax-code
```

[Archiv herunterladen und SHA-256 prüfen](https://sandbaseai.github.io/cli/#verify-archive) · [GitHub Releases](https://github.com/sandbaseai/cli/releases)

---

## Preise

- Daten-APIs (Suche, Social Media, Scraping, E-Commerce, Finanzen): 100 kostenlose Aufrufe pro Tag und Organisation (geteilt über alle berechtigten APIs, Reset um 00:00 UTC), danach Abrechnung pro Aufruf zum Preis, den `sandbase inspect` anzeigt.
- Suchen, Inspizieren, Laufstatus, Guthaben und Datei-Upload sind kostenlos.
- Modelle (LLM, Bild, Video, Audio) werden pro Aufruf oder pro Million Tokens berechnet.

`sandbase inspect <tool>` zeigt immer den aktuellen Preis und bei berechtigten APIs `pricing.free_quota`; `sandbase balance --json` zeigt die heute verbleibenden Gratis-Aufrufe als `free_api_quota`. Preise können sich ändern — verlasse dich auf die echte Antwort.

## Befehle

Befehle einzeln ausführen. Ersetze `codex` durch die Client-ID aus dem Katalog.

| Aufgabe | Befehl |
| --- | --- |
| Unterstützte Clients auflisten | `sandbase catalog --json` |
| Autorisieren + konfigurieren | `sandbase connect --client codex` |
| Lokale Konfiguration und Verbindung zu SandBase prüfen | `sandbase doctor --client codex` |
| Nur zum Trennen den SandBase-Eintrag entfernen | `sandbase unregister --client codex` |

### MCP-Tools (nach Verbindung verfügbar)

| Tool | Zweck |
|------|-------|
| `sandbase_discover` | 8.500+ Modelle und APIs durchsuchen |
| `sandbase_inspect` | Schema, Preise und Vorlage abrufen |
| `sandbase_run` | Modell oder API ausführen |
| `sandbase_run_get` | Status asynchroner Aufgaben abfragen |
| `sandbase_runs` | Letzte API-Aufrufe und Kosten anzeigen |
| `sandbase_account` | Kontostand und heutige kostenlose Daten-API-Aufrufe (`free_api_quota`) prüfen (kostenlos) |

---

## Sicherheit

- **Keine Secrets in URLs oder CLI-Argumenten** — OAuth Device Flow + PKCE
- **Eingeschränkte Dateiberechtigungen** — Anmeldedaten mit `0600` gespeichert
- **Automatischer Rollback** — Bei Fehler wird alles sauber zurückgesetzt
- **Jederzeit widerrufen** — [SandBase Dashboard](https://www.sandbase.ai/console/keys)

---

## Loslegen

```sh
sandbase connect
```

**[Konto erstellen →](https://sandbase.ai)**

Wenn SandBase dir Einrichtungszeit spart, [gib dem Projekt einen Star](https://github.com/sandbaseai/cli). So können weitere Agent-Nutzer es leichter entdecken.

## Praktische Anleitung

- [Offizielle MCP Registry](https://registry.modelcontextprotocol.io/v0.1/servers?search=io.github.sandbaseai%2Fcli)

## Lizenz

Apache-2.0
