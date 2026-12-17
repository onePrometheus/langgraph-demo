# langgraph-demo

Exemples progressifs autour de LangGraph en TypeScript avec un modèle Mistral local via Ollama.

## Prérequis

- Node.js 20+
- [Ollama](https://ollama.com/) lancé en local avec le modèle par défaut :

```bash
ollama pull ministral-3:3b
npm install
```

Configuration optionnelle via variables d'environnement (voir `.env.example`) : `OLLAMA_MODEL` et `OLLAMA_BASE_URL`.

## Les composants principaux

- **Model** (`src/config/llm.ts`) : le client LLM (`ChatOllama`) créé via `createModel()`. Il prend une liste de messages et retourne un `AIMessage`. On peut lui déclarer des outils avec `.bindTools(tools)`.
- **Graph** (`graph.ts`) : un `StateGraph` basé sur un `StateSchema` partagé (`messages` avec `MessagesValue`, qui accumule l'historique). Il relie des **nœuds** (fonctions qui retournent uniquement le delta d'état) via des arêtes fixes (`addEdge`) ou conditionnelles (`addConditionalEdges`), puis `.compile()` le rend exécutable.
- **Invoke** (`index.ts`) : `await graph.invoke({ messages: [...] })` exécute le graphe de `START` jusqu'à `END` et renvoie l'état final complet.
- **Tools** (`tools.ts`) : des fonctions déclarées avec `tool()` et un schéma Zod décrivant leurs paramètres. Lorsque le modèle émet des `tool_calls`, `ToolNode` les exécute et injecte les résultats (`ToolMessage`) dans le state.
- **Checkpointer & Thread** (`MemorySaver`, `thread_id`) : passé à `.compile({ checkpointer })`, le checkpointer sauvegarde l'état après chaque étape. Fournir le même `thread_id` dans `config.configurable` recharge l'historique d'une conversation ; un autre `thread_id` isole un nouveau contexte.
- **Stream** (`graph.stream`) : alternative à `invoke` qui diffuse l'exécution au fil de l'eau selon un ou plusieurs `streamMode` (`messages` pour les tokens LLM, `updates` pour les deltas par nœud, `values` pour l'état complet, `custom` pour les événements émis via `config.writer`).
- **Structured output** (`withStructuredOutput`) : contraint le modèle à produire un objet conforme à un schéma Zod (via le format JSON Schema natif d'Ollama) et retourne directement une donnée typée et validée.
- **Human-in-the-loop** (`humanInTheLoopMiddleware`, `Command`) : met en pause un agent `createAgent` avant certains appels d'outils sensibles (via un checkpointer + `thread_id`), expose l'action dans `__interrupt__`, puis reprend via `new Command({ resume })` après décision humaine (`approve`, `edit` ou `reject`).
- **Interrupt & Command** (`interrupt`, `Command`) : primitives bas niveau de LangGraph pour mettre un nœud en pause (`interrupt(payload)`), récupérer une entrée humaine, puis reprendre (`new Command({ resume })`) et router dynamiquement (`new Command({ update, goto })`).
- **Filesystem middleware** (`createFilesystemMiddleware`, `FilesystemBackend`) : fourni par `deepagents`, expose des outils fichiers (`ls`, `read_file`, `write_file`, `edit_file`, `grep`, `glob`) branchés sur un backend interchangeable (`StateBackend` en mémoire ou `FilesystemBackend` sur disque avec `virtualMode: true`).
- **Subagents** (`createSubAgentMiddleware`) : fourni par `deepagents`, ajoute l'outil `task` à un agent orchestrateur pour déléguer des tâches à des sous-agents spécialisés qui tournent dans un contexte isolé (stateless) et ne renvoient que leur rapport final.
- **MCP** (`MCPAdapter` de `@langchain/mcp-adapters`) : connecte un agent à un ou plusieurs serveurs Model Context Protocol (`stdio` ou HTTP/SSE) et convertit dynamiquement leurs outils en outils LangChain via `listTools()`.
- **ACP** (`@agentclientprotocol/sdk`) : protocole standard (JSON-RPC NDJSON sur `stdio`) pour exposer un agent à un client ou un IDE (ex. Zed). Là où MCP connecte un agent à des outils, ACP connecte un éditeur/client à un agent (handshake `initialize`, sessions, streaming `session/update`).

## Cas d'usage

### `01-basic-inference` — Inférence simple

Graphe linéaire sans outil : `START → model → END`.
Pose les bases : définition du state, un nœud qui appelle le LLM, et exécution via `invoke`.

```bash
npm run uc:01
npm run uc:01 -- "Ton prompt personnalisé"
```

### `02-tool-calling` — Appel d'outils

Boucle agentique avec deux outils locaux (`get_weather` et `calculate`) :
`START → model ──(tool_calls ?)──▶ tools → model → ... → END`.

Le modèle décide s'il a besoin d'appeler un ou plusieurs outils, `ToolNode` les exécute, puis le graphe repasse par `model` pour formuler la réponse finale.

```bash
npm run uc:02
npm run uc:02 -- "Quel temps fait-il à Bordeaux ?"
```

### `03-short-term-memory` — Mémoire court terme

Même graphe linéaire que le UC 01, compilé avec un `MemorySaver`.
Montre la conservation de l'historique entre plusieurs `invoke()` sur un même `thread_id`, et l'isolation sur un `thread_id` distinct.

```bash
npm run uc:03
```

### `04-streaming` — Streaming multi-modes

Graphe à deux nœuds (`START → prepare → model → END`) consommé via `graph.stream` en combinant `["updates", "messages", "custom"]`.
Affiche en temps réel les événements custom (`config.writer`), les tokens du modèle au fil de l'eau, et la fin de chaque nœud.

```bash
npm run uc:04
npm run uc:04 -- "Écris un haïku sur le code minimaliste."
```

### `05-structured-output` — Sortie structurée (Zod)

Graphe à state métier typé (`input` → `analysis`) utilisant `model.withStructuredOutput(TicketAnalysisSchema)`.
Extrait d'un texte libre une analyse de ticket validée (`category`, `priority`, `summary`, `actionItems`) sous forme d'objet TypeScript typé.

```bash
npm run uc:05
npm run uc:05 -- "L'export CSV plante avec une erreur 500 quand il y a des accents."
```

### `06-human-in-the-loop` — Validation humaine (middleware HITL)

Agent `createAgent` configuré avec `humanInTheLoopMiddleware` et un `MemorySaver` :
- `send_email` interrompt l'exécution et demande une décision interactive dans le terminal (`approve`, `edit` ou `reject`) avant reprise via `Command({ resume })`.
- `get_account_balance` est en lecture seule (`false`) et s'exécute sans interruption.

```bash
npm run uc:06
npm run uc:06 -- "Quel est le solde de mon compte courant ?"
```

### `07-todo-list` — Plan & Execute avec validation humaine (`StateGraph`)

Graphe explicite combinant planification structurée, boucle de révision humaine et exécution déterministe étape par étape :
`START → plan ⇄ review (interrupt) → execute (boucle) → summarize → END`.

- `plan` génère ou ajuste la liste de tâches (`withStructuredOutput`).
- `review` met le graphe en pause (`interrupt`) pour te laisser valider ou demander des ajustements (`Command({ goto: "plan" | "execute" })`).
- `execute` traite chaque tâche une par une avec les outils locaux (`get_weather`, `search_trains`, `search_hotels`, `search_restaurants`) et coche l'avancement en streaming, avant `summarize`.

```bash
npm run uc:07
npm run uc:07 -- "Organise un déplacement d'une nuit à Bordeaux avec restaurant et budget."
```

### `08-filesystem` — Accès fichiers isolé (middleware filesystem)

Agent `createAgent` équipé de `createFilesystemMiddleware` (`deepagents`) sur un `FilesystemBackend` confiné dans `src/use-cases/08-filesystem/workspace/` (`virtualMode: true`, sans `delete` ni `execute`).
Permet à l'agent de lister, lire, rechercher et écrire des fichiers dans ce dossier dédié.

```bash
npm run uc:08
npm run uc:08 -- "Cherche 'HITL' dans le workspace et indique dans quel fichier il apparaît."
```

### `09-subagents` — Délégation à des sous-agents spécialisés

Agent orchestrateur équipé de `createSubAgentMiddleware` (`deepagents`) sans outil métier direct : il délègue via `task` à deux sous-agents isolés (`tech-researcher` et `cost-estimator`), chacun ayant ses propres outils, puis synthétise leurs rapports.

```bash
npm run uc:09
npm run uc:09 -- "Compare Deep Agents et LangGraph, puis estime le coût cloud pour 20000 requêtes/mois."
```

### `10-mcp-tools` — Outils fournis par un serveur MCP (`stdio`)

Un serveur MCP local autonome (`mcp-server.ts`, `@modelcontextprotocol/sdk`) expose deux outils (`get_stock` et `convert_eur`) sur `stdio`.
`MCPAdapter` (`@langchain/mcp-adapters`) lance ce serveur en sous-processus, découvre dynamiquement ses outils via `listTools()`, puis les injecte dans `createAgent`.

```bash
npm run uc:10
npm run uc:10 -- "Quel est le stock de l'écran et son prix en GBP ?"
```

### `11-acp` — Agent Client Protocol (`stdio`, dialogue entre 2 agents)

Expose un `StateGraph` LangGraph (`MemorySaver` + streaming `messages`) en tant qu'agent ACP standard (`acp-agent.ts`).
Le client ACP (`index.ts`) lance **deux agents ACP indépendants** en sous-processus `stdio` (**Alice** et **Bob**), effectue le handshake `initialize` + `session/new` sur chacun, puis relaie leurs échanges sur plusieurs tours en streamant les `session/update` (`agent_message_chunk`).

```bash
# 4 échanges par défaut entre Alice et Bob
npm run uc:11

# Choisir le nombre de tours (ex: 6 prises de parole)
npm run uc:11 -- 6
```

## Structure

```text
src/
├── config/llm.ts                     # Modèle Ollama partagé
└── use-cases/
    ├── 01-basic-inference/           # Inférence simple
    ├── 02-tool-calling/              # Boucle LLM + outils
    ├── 03-short-term-memory/         # Persistance par thread (MemorySaver)
    ├── 04-streaming/                 # Streaming (updates, messages, custom)
    ├── 05-structured-output/         # Extraction structurée avec Zod
    ├── 06-human-in-the-loop/         # Middleware HITL (approve / edit / reject)
    ├── 07-todo-list/                 # Graphe Plan → Review (HITL) → Execute → Summarize
    ├── 08-filesystem/                # Middleware filesystem (ls, read, write, edit, grep)
    ├── 09-subagents/                 # Orchestrateur + sous-agents spécialisés (task)
    ├── 10-mcp-tools/                 # Serveur MCP local (stdio) + MCPAdapter
    └── 11-acp/                       # Agent LangGraph exposé en ACP (stdio) + client ACP
```
