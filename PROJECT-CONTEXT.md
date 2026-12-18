# token-router — Architecture Design Document

## Vision
A zero-config MCP server that transparently routes AI requests to the cheapest
model capable of handling them. Drop it into Claude Code, Cursor, or Windsurf
in under 60 seconds. Watch your token costs drop by 60–87%.

---

## Repository Structure
```
token-router/
├── packages/
│   ├── core/               # Shared routing logic (framework-agnostic TS)
│   │   ├── src/
│   │   │   ├── classifier/     # Complexity scoring engine
│   │   │   ├── router/         # Model selection + fallback logic
│   │   │   ├── providers/      # Anthropic, OpenAI, Gemini, Ollama adapters
│   │   │   ├── metrics/        # Token counting + savings tracking
│   │   │   └── config/         # Config schema + validation
│   │   └── package.json
│   │
│   ├── mcp-server/         # MCP Server (primary distribution)
│   │   ├── src/
│   │   │   ├── index.ts        # MCP server entrypoint
│   │   │   ├── tools.ts        # MCP tool definitions
│   │   │   └── handlers.ts     # Tool call handlers
│   │   └── package.json
│   │
│   └── dashboard/          # Web UI (Vite + React)
│       ├── src/
│       │   ├── App.tsx
│       │   ├── pages/
│       │   │   ├── Dashboard.tsx   # Live savings meter
│       │   │   ├── Config.tsx      # Visual config editor
│       │   │   └── Logs.tsx        # Request history + routing decisions
│       │   └── components/
│       └── package.json
│
├── config.example.json     # Annotated example config
├── docker-compose.yml      # One-command full stack
├── README.md
└── package.json            # pnpm workspace root
```

---

## Core Concepts

### 1. The Routing Pipeline
Every incoming message passes through this pipeline:

```
Incoming Message
      │
      ▼
┌─────────────────────┐
│  Complexity Scorer  │  → scores 0.0–1.0 using heuristic signals
└─────────────────────┘
      │
      ▼
┌─────────────────────┐
│   Tier Selector     │  → maps score to model tier (small/medium/large)
└─────────────────────┘
      │
      ▼
┌─────────────────────┐
│  Provider Adapter   │  → translates to provider-specific API call
└─────────────────────┘
      │
      ▼
┌─────────────────────┐
│  Fallback Handler   │  → on failure/timeout, escalates to next tier
└─────────────────────┘
      │
      ▼
┌─────────────────────┐
│  Metrics Recorder   │  → logs tokens used, cost, tier selected, savings
└─────────────────────┘
      │
      ▼
Response → Agent
```

### 2. Complexity Scorer (Heuristic Engine)
No extra API call needed. Scores based on:

| Signal | Weight | Examples |
|--------|--------|---------|
| Message token count | 0.25 | >500 tokens = complex |
| Keyword presence | 0.25 | "debug", "refactor", "architect" = complex |
| Code block presence | 0.15 | ``` blocks = elevated |
| Question complexity | 0.20 | Multi-part questions = elevated |
| Conversation depth | 0.15 | Turn 10+ = elevated |

Score thresholds (user-configurable):
- 0.0–0.35 → **small** model (Haiku / GPT-4o-mini)
- 0.35–0.65 → **medium** model (Sonnet / GPT-4o)
- 0.65–1.0 → **large** model (Opus / GPT-4-turbo)

### 3. Provider Adapters
Each provider adapter implements one interface:

```typescript
interface ProviderAdapter {
  name: string
  models: { small: string; medium: string; large: string }
  call(params: RouteRequest): Promise<RouteResponse>
  estimateCost(tokens: TokenUsage): CostEstimate
}
```

Supported providers at launch:
- **Anthropic** — Haiku 3.5 / Sonnet 4 / Opus 4
- **OpenAI** — GPT-4o-mini / GPT-4o / GPT-4-turbo
- **Ollama** — configurable local model tiers

### 4. Config Schema (config.json)
```json
{
  "provider": "anthropic",
  "apiKey": "${ANTHROPIC_API_KEY}",
  "thresholds": {
    "small": 0.35,
    "medium": 0.65
  },
  "models": {
    "small":  "claude-haiku-4-5-20251001",
    "medium": "claude-sonnet-4-6",
    "large":  "claude-opus-4-6"
  },
  "fallback": {
    "enabled": true,
    "escalateOnError": true,
    "escalateOnTimeout": 10000
  },
  "dashboard": {
    "enabled": true,
    "port": 3456
  },
  "metrics": {
    "persist": true,
    "retentionDays": 30
  }
}
```

---

## MCP Server Design

### Exposed Tools
The MCP server exposes these tools to the agent:

```
route_message       — primary tool: route a message through the tier system
get_routing_stats   — return current session savings summary
get_config          — return current routing config
update_threshold    — adjust tier thresholds on the fly
force_tier          — override routing for next N messages (debugging)
```

### MCP Registration (Claude Code)
User adds to their `.mcp.json`:
```json
{
  "mcpServers": {
    "token-router": {
      "command": "npx",
      "args": ["-y", "token-router"]
    }
  }
}
```
That's it. No other setup for basic usage.

---

## Dashboard Design

### Pages

**1. Dashboard (Home)**
- Live token savings meter (animated, prominent)
- Today's stats: calls made, tokens saved, $ saved, average tier distribution
- Tier distribution donut chart (% small / medium / large)
- Recent routing decisions feed (last 10 calls, live)
- "Connect your agent" quick-start panel (shown until first call)

**2. Config Editor**
- Visual sliders for complexity thresholds
- Model picker dropdowns per tier
- Provider selector with API key input (masked)
- Live preview: "With these settings, your last 100 calls would have cost $X"
- Export config as JSON button

**3. Logs**
- Full request history table
- Columns: timestamp, message preview, score, tier selected, tokens, cost, savings
- Filterable by tier, provider, date range
- Click any row → full request detail modal

### Design Aesthetic
- Dark theme, data-dense, terminal-inspired but polished
- Monospace font for metrics/numbers, clean sans for labels
- Accent color: electric green (savings = positive = green)
- Animated savings counter on the hero stat
- Feels like a developer tool, not a consumer app

---

## Installation Paths

### Path A — Non-coder (30 seconds)
```bash
npx token-router init
```
Wizard asks: provider? API key? Opens dashboard at localhost:3456.
Outputs the MCP config snippet to paste into Claude Code / Cursor.

### Path B — Developer (manual)
```bash
npm install -g token-router
token-router start
```
Edit config.json directly. Dashboard at localhost:3456.

### Path C — Docker (self-hosted teams)
```bash
docker-compose up
```
Full stack: MCP server + dashboard + SQLite metrics persistence.

---

## OSS Repo Strategy

### README Structure (for stars/forks)
1. Hero stat: "Cut your AI costs by up to 87% in 60 seconds"
2. Animated GIF: dashboard showing savings ticking up
3. One-command install
4. How it works (the pipeline diagram)
5. Supported providers table
6. Configuration reference
7. Contributing guide

### Launch Plan
1. Ship v0.1 with Anthropic only + dashboard
2. Post on r/ClaudeAI, r/cursor, Hacker News Show HN
3. Add OpenAI in v0.2 (doubles addressable audience)
4. Add Ollama in v0.3 (self-hosted crowd = very engaged OSS users)

### Versioning
- Semantic versioning: MAJOR.MINOR.PATCH
- Changelog in CHANGELOG.md
- GitHub releases with binaries

---

## Key Technical Decisions

| Decision | Choice | Rationale |
|----------|--------|-----------|
| Monorepo tool | pnpm workspaces | Fast, standard in TS ecosystem |
| MCP SDK | @modelcontextprotocol/sdk | Official, maintained by Anthropic |
| Dashboard framework | Vite + React + Recharts | Fast dev, small bundle |
| Metrics storage | SQLite (better-sqlite3) | Zero-dependency, file-based, portable |
| Config validation | Zod | Runtime safety + TypeScript inference |
| Testing | Vitest | Fast, native TS, works with pnpm |
| Linting | ESLint + Prettier | Standard |
| CI | GitHub Actions | Free, integrates with npm publish |

---

## Milestones

### v0.1 — MVP (build now)
- [ ] Core classifier (heuristic)
- [ ] Anthropic adapter (Haiku / Sonnet / Opus)
- [ ] MCP server with `route_message` tool
- [ ] Dashboard: home + config pages
- [ ] `npx token-router init` wizard
- [ ] README with GIF

### v0.2 — Multi-provider
- [ ] OpenAI adapter
- [ ] Gemini adapter
- [ ] Dashboard: logs page
- [ ] LLM-based classifier (opt-in)

### v0.3 — Power features
- [ ] Ollama adapter
- [ ] Docker compose
- [ ] Cost forecasting in dashboard
- [ ] Prompt caching integration