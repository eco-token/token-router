# 🌿 token-router

> **Cut your AI costs by up to 87% in 60 seconds.**  
> A smart MCP server that routes every query to the cheapest model capable of answering it — transparently, automatically, and without touching your code.

[![npm version](https://img.shields.io/npm/v/@eco-token/mcp-server.svg)](https://www.npmjs.com/package/@eco-token/mcp-server)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)
[![CI](https://github.com/eco-token/token-router/actions/workflows/ci.yml/badge.svg)](https://github.com/eco-token/token-router/actions)
[![Part of eco-token](https://img.shields.io/badge/eco--token-suite-4ade80)](https://github.com/eco-token)

Part of the **[eco-token](https://github.com/eco-token)** suite — AI agents that don't cost the earth 🌍

---

## Why token-router?

Your coding agent sends every message — `"Hello"`, `"What is 2+2?"`, `"Refactor my entire auth system"` — to the same expensive frontier model. That's like driving a Formula 1 car to buy groceries.

**token-router** scores each query for complexity and routes it to the right tier:

| Complexity | Example | Model Used | Cost |
|---|---|---|---|
| Simple | "What does this variable do?" | Haiku / GPT-4o-mini | ~$0.00025/1K |
| Medium | "Summarize this function" | Sonnet / GPT-4o | ~$0.003/1K |
| Complex | "Debug this race condition" | Opus / GPT-4-turbo | ~$0.015/1K |

**Result: ~70% of queries go to the small tier. Average savings: 60–87%.**

---

## Quick Start (60 seconds)

```bash
npx @eco-token/mcp-server init
```

The wizard asks for your provider and API key, saves a config, and gives you the MCP snippet to paste.

Then add to your `.mcp.json` (Claude Code / Cursor / Windsurf):

```json
{
  "mcpServers": {
    "token-router": {
      "command": "npx",
      "args": ["-y", "@eco-token/mcp-server"]
    }
  }
}
```

Restart your agent. Done. 🌿

---

## How It Works

```
Your Agent
    │
    ▼
[token-router MCP Server]
    │
    ├─ Scores query complexity (0.0–1.0) using heuristic signals:
    │    • Message token count  (25%)
    │    • Keyword presence     (25%)
    │    • Question complexity  (20%)
    │    • Code block presence  (15%)
    │    • Conversation depth   (15%)
    │
    ├─ Routes to cheapest capable tier
    │    Score < 0.35 → Small  (Haiku / GPT-4o-mini)
    │    Score < 0.65 → Medium (Sonnet / GPT-4o)
    │    Score ≥ 0.65 → Large  (Opus / GPT-4-turbo)
    │
    └─ Falls back to next tier on error/timeout
    
AI Provider (Anthropic / OpenAI / Ollama)
```

No extra API calls. No latency overhead. Just smart routing.

---

## Supported Providers

| Provider | Small | Medium | Large |
|---|---|---|---|
| **Anthropic** ✅ | claude-haiku-4-5 | claude-sonnet-4-6 | claude-opus-4-6 |
| **OpenAI** ✅ | gpt-4o-mini | gpt-4o | gpt-4-turbo |
| **Ollama** ✅ | llama3.2:1b | llama3.2:8b | llama3.1:70b |
| Gemini | _(v0.2)_ | _(v0.2)_ | _(v0.2)_ |

---

## Configuration

Config is auto-created by the init wizard at `~/.eco-token/config.json`.  
You can also place `eco-token.config.json` in your project root.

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
    "escalateOnError": true,
    "escalateOnTimeoutMs": 10000,
    "maxEscalations": 2
  },
  "dashboard": {
    "enabled": true,
    "port": 3456
  }
}
```

### Tuning Thresholds

Lower the `small` threshold to save more (more queries go to cheap models):
```json
{ "thresholds": { "small": 0.25, "medium": 0.60 } }
```

Or use `force_tier` in the MCP tool to override for specific queries.

---

## MCP Tools

token-router exposes these tools to your agent:

| Tool | Description |
|---|---|
| `route_message` | Route a message through the tier system |
| `get_routing_stats` | Get token savings for the current session |
| `update_thresholds` | Adjust tier thresholds on the fly |
| `get_config` | View current config (API key redacted) |

---

## Dashboard

A local web dashboard runs at `http://localhost:3456` showing:
- 💰 Live token savings meter
- 📊 Tier distribution chart
- 📋 Recent routing decisions
- ⚙️ Visual config editor

---

## Monorepo Structure

```
token-router/
├── packages/
│   ├── core/         — routing engine (framework-agnostic TypeScript)
│   ├── mcp-server/   — MCP server + npx init wizard
│   └── dashboard/    — Vite + React web UI
├── CONTRIBUTING.md
├── LICENSE           — MIT
└── README.md
```

---

## Contributing

PRs welcome! Adding a new provider is the easiest contribution — see [CONTRIBUTING.md](CONTRIBUTING.md).

```bash
git clone https://github.com/eco-token/token-router.git
cd token-router
npm install
npm run test
```

---

## Part of the eco-token Suite

| Package | What it does |
|---|---|
| **token-router** ← you are here | Smart model routing |
| [mcp-trim](https://github.com/eco-token/mcp-trim) | Compress bloated MCP tool outputs |
| [dynamic-tools](https://github.com/eco-token/dynamic-tools) | Load only the MCP tools you need |
| [codebase-index](https://github.com/eco-token/codebase-index) | AST-based repo indexer for coding agents |

---

## License

MIT © [eco-token](https://github.com/eco-token)
