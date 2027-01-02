<p align="center">
  <h1 align="center">@sandbaseai/cli</h1>
  <p align="center">
    <strong>Connectez Codex ou Claude Code à SandBase via MCP. Recherchez des modèles et des API, consultez les tarifs et suivez vos tâches depuis le terminal.</strong>
  </p>
  <p align="center">
    <a href="./README.md">English</a> | <a href="./README.zh-CN.md">中文</a> | <a href="./README.ja.md">日本語</a> | <a href="./README.ko.md">한국어</a> | <a href="./README.es.md">Español</a> | Français | <a href="./README.de.md">Deutsch</a> | <a href="./README.pt-BR.md">Português</a>
  </p>
  <p align="center">
    <a href="https://github.com/sandbaseai/cli/releases/latest"><img alt="Version GitHub" src="https://img.shields.io/github/v/release/sandbaseai/cli"></a>
    <a href="https://github.com/sandbaseai/cli/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/sandbaseai/cli/actions/workflows/ci.yml/badge.svg"></a>
    <a href="https://registry.modelcontextprotocol.io/v0.1/servers?search=io.github.sandbaseai%2Fcli"><img alt="Registre MCP officiel" src="https://img.shields.io/badge/MCP%20Registry-listed-5a67d8"></a>
    <a href="https://github.com/sandbaseai/cli/blob/main/LICENSE"><img alt="Licence" src="https://img.shields.io/github/license/sandbaseai/cli"></a>
    <a href="https://github.com/sandbaseai/cli/stargazers"><img alt="GitHub Stars" src="https://img.shields.io/github/stars/sandbaseai/cli?style=social"></a>
  </p>
</p>

<p align="center">
  <img src="https://raw.githubusercontent.com/sandbaseai/cli/main/.github/assets/sandbase-cli-hero.webp" alt="SandBase CLI MCP bridge" width="100%">
</p>

---

SandBase CLI relie votre agent à plus de 8 500 modèles d’IA et API via [MCP](https://modelcontextprotocol.io).

Comparez les [modèles qui analysent les images et appellent des outils](https://sandbaseai.github.io/cli/catalog/#filters=q=vision+models+tool+calling&sort=input&limit=5) sans installation ni clé API. Le catalogue en anglais les classe par tarif de base des jetons d’entrée. Ouvrez **Code examples** pour consulter les exemples.

Collez cette ligne dans votre agent, il fait le reste : il lit la Skill, exécute `connect` et vous demande seulement d’approuver la connexion dans le navigateur :

```
set up https://www.sandbase.ai/SKILL.md
```

L’installation avec npm nécessite **Node.js 20 ou une version ultérieure**. Vérifiez la version avec `node --version`.

macOS / Linux · [Windows PowerShell](https://sandbaseai.github.io/cli/windows/?client=minimax-code#install)

```sh
npm install -g @sandbaseai/cli@latest &&
sandbase --version
```

<details>
<summary>Windows PowerShell · Aperçu de la configuration de MiniMax Code sans installation globale</summary>

La CLI peut être téléchargée au premier lancement. Cette commande affiche les étapes sans ouvrir de session ni modifier vos réglages.

```powershell
npx.cmd -y @sandbaseai/cli@latest catalog --client minimax-code
```

</details>

Aide en anglais pour les erreurs d’installation · [Windows PowerShell](https://sandbaseai.github.io/cli/windows/?client=minimax-code#try) · [macOS et Linux](https://sandbaseai.github.io/cli/?client=minimax-code#resume)

Ou installez la formule Homebrew officielle sur macOS ou Linux :

```sh
brew install sandbaseai/tap/sandbaseai-cli &&
sandbase --version
```

À partir de la v0.3.30, `sandbase catalog` regroupe les clients par méthode de configuration. La commande suivante affiche les étapes pour MiniMax Code sans connexion ni modification de la configuration.

```sh
sandbase catalog --client minimax-code
```

**[Choisir un client](https://sandbaseai.github.io/cli/#connect)** · Exemple pour MiniMax Code

```sh
sandbase connect --client minimax-code
```

**La configuration automatique** peut configurer plusieurs clients détectés et installer des Skills en local avant la connexion dans le navigateur. Pour un seul client, utilisez `--client`.

```sh
sandbase connect
```

Validez la connexion dans le navigateur. Si aucun navigateur ne s’ouvre, ouvrez le lien affiché dans le terminal sur un appareil de confiance. Redémarrez le client et ouvrez une nouvelle session.

## Stack open source SandBase

- **[SandBase SDK](https://github.com/sandbaseai/sandbase#start-here)** — Exemples en Python, TypeScript, Go et HTTP.
- **[SandBase Harness](https://github.com/sandbaseai/sandbase-harness)** — runtime d'agents auto-hébergé avec sessions persistantes, isolation, approbations, audit et relecture.
- **[SandBase Agent Skills](https://github.com/sandbaseai/sandbase-skills)** — Skills installables pour la recherche, la veille sociale, le marketing et les workflows métier.

---

## Workflow agent vérifiable

Après la connexion, demandez à votre agent de suivre cette séquence vérifiable :

1. Utiliser `sandbase_discover` pour trouver les modèles ou API adaptés.
2. Utiliser `sandbase_inspect` pour lire le schéma d’entrée, les tarifs actuels et les prérequis.
3. Confirmer l’endpoint, les paramètres et le coût potentiel avant d’appeler `sandbase_run`.
4. Pour les tâches asynchrones, interroger `sandbase_run_get` avec le `run_id` retourné.
5. Utiliser `sandbase_runs` pour vérifier l’état et le coût enregistré des exécutions récentes.
6. Utiliser `sandbase_account` pour consulter le solde actuel.

Commencez, par exemple, par une recherche non facturable :

> Trouve des modèles d’image adaptés à une illustration produit carrée. Compare les entrées requises et les tarifs actuels des deux meilleurs candidats. Ne lance encore aucun modèle.

Le catalogue, les prix, la latence et la disponibilité peuvent évoluer. Utilisez la réponse actuelle des outils plutôt que des valeurs d’exemple statiques.

---

## Clients pris en charge (27 cibles)

<!-- client-catalog -->
Sélectionnez un client pour afficher les commandes de configuration. Seul le premier groupe prend en charge la détection automatique.

- **Adaptateurs CLI (19)**  [Codex](https://sandbaseai.github.io/cli/?client=codex#connect) · [Claude Code](https://sandbaseai.github.io/cli/?client=claude-code#connect) · [Cursor](https://sandbaseai.github.io/cli/?client=cursor#connect) · [Windsurf](https://sandbaseai.github.io/cli/?client=windsurf#connect) · [Gemini CLI](https://sandbaseai.github.io/cli/?client=gemini-cli#connect) · [OpenCode](https://sandbaseai.github.io/cli/?client=opencode#connect) · [Hermes](https://sandbaseai.github.io/cli/?client=hermes#connect) · [OpenClaw](https://sandbaseai.github.io/cli/?client=openclaw#connect) · [Cursor CLI](https://sandbaseai.github.io/cli/?client=cursor-cli#connect) · [Warp](https://sandbaseai.github.io/cli/?client=warp#connect) · [Kimi CLI](https://sandbaseai.github.io/cli/?client=kimi-cli#connect) · [MiniMax Code](https://sandbaseai.github.io/cli/?client=minimax-code#connect) · [Rovo CLI](https://sandbaseai.github.io/cli/?client=rovo#connect) · [Qwen Code](https://sandbaseai.github.io/cli/?client=qwen-code#connect) · [Kiro IDE](https://sandbaseai.github.io/cli/?client=kiro#connect) · [Kiro CLI](https://sandbaseai.github.io/cli/?client=kiro-cli#connect) · [Amp](https://sandbaseai.github.io/cli/?client=amp#connect) · [Crush](https://sandbaseai.github.io/cli/?client=crush#connect) · [iFlow CLI (legacy)](https://sandbaseai.github.io/cli/?client=iflow-cli#connect) (Installations existantes uniquement)
- **Coller le prompt généré (5)**  [Antigravity](https://sandbaseai.github.io/cli/?client=antigravity#connect) · [Trae](https://sandbaseai.github.io/cli/?client=trae#connect) · [Qoder](https://sandbaseai.github.io/cli/?client=qoder#connect) · [WorkBuddy](https://sandbaseai.github.io/cli/?client=workbuddy#connect) · [Pi](https://sandbaseai.github.io/cli/?client=pi#connect)
- **Importer la configuration de bureau (2)**  [Claude Desktop](https://sandbaseai.github.io/cli/?client=claude-desktop#connect) · [Cowork](https://sandbaseai.github.io/cli/?client=cowork#connect)
- **Configurer MCP dans un espace de travail compatible (1)**  [ChatGPT](https://sandbaseai.github.io/cli/?client=chatgpt#connect)
<!-- /client-catalog -->

Vous voulez vérifier la compatibilité avant de vous connecter ou de modifier la configuration locale ? Exécutez le catalogue en lecture seule pour confirmer les clients pris en charge :

```sh
sandbase catalog --json
```

[Vérifier la connexion de MiniMax Code après la configuration (en anglais)](https://sandbaseai.github.io/cli/guides/minimax-code/#verify) · [Tous les guides MCP (en anglais)](https://sandbaseai.github.io/cli/guides/)

```sh
sandbase doctor --client minimax-code
```

[Télécharger l’archive et vérifier son empreinte SHA-256](https://sandbaseai.github.io/cli/#verify-archive) · [GitHub Releases](https://github.com/sandbaseai/cli/releases)

---

## Tarifs

- Les API de données (recherche, réseaux sociaux, scraping, e-commerce, finance) incluent 100 appels gratuits par jour et par organisation (partagés entre les API éligibles, remis à zéro à 00:00 UTC), puis sont facturées à l’appel, au prix affiché par `sandbase inspect`.
- La découverte, l’inspection, le statut des exécutions, le solde et l’envoi de fichiers sont gratuits.
- Les modèles (LLM, image, vidéo, audio) sont facturés à l’appel ou au million de tokens.

`sandbase inspect <tool>` affiche toujours le prix actuel et, pour les API éligibles, `pricing.free_quota` ; `sandbase balance --json` indique les appels gratuits restants du jour dans `free_api_quota`. Les prix peuvent changer : fiez-vous à la réponse réelle.

## Commandes

Exécutez les commandes séparément. Remplacez `codex` par l’identifiant du client dans le catalogue.

| Action | Commande |
| --- | --- |
| Lister les clients | `sandbase catalog --json` |
| Autoriser + configurer | `sandbase connect --client codex` |
| Vérifier la configuration locale et la connexion à SandBase | `sandbase doctor --client codex` |
| Retirer l’entrée SandBase uniquement pour se déconnecter | `sandbase unregister --client codex` |

### Outils MCP (disponibles après connexion)

| Outil | Usage |
|-------|-------|
| `sandbase_discover` | Rechercher parmi 8 500+ modèles et APIs |
| `sandbase_inspect` | Obtenir le schéma, les prix et le modèle d'exécution |
| `sandbase_run` | Exécuter un modèle ou une API |
| `sandbase_run_get` | Vérifier le statut des tâches asynchrones |
| `sandbase_runs` | Voir les appels récents et les coûts |
| `sandbase_account` | Vérifier le solde et les appels gratuits aux API de données du jour (`free_api_quota`) (gratuit) |

---

## Sécurité

- **Zéro secret dans les URLs ou arguments** — OAuth device flow + PKCE
- **Permissions de fichier restreintes** — Identifiants en `0600`
- **Rollback automatique** — En cas d'échec, tout est restauré
- **Révocation à tout moment** — [Dashboard SandBase](https://www.sandbase.ai/console/keys)

---

## Commencer

```sh
sandbase connect
```

**[Créer un compte →](https://sandbase.ai)**

Si SandBase vous fait gagner du temps de configuration, [ajoutez une étoile au projet](https://github.com/sandbaseai/cli). Cela aidera d’autres utilisateurs d’agents à le découvrir.

## Guide pratique

- [Registre MCP officiel](https://registry.modelcontextprotocol.io/v0.1/servers?search=io.github.sandbaseai%2Fcli)

## Licence

Apache-2.0
