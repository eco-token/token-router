# Contributing to token-router

Thanks for helping make AI more efficient — and the planet a little happier. 🌿

## Getting Started

```bash
git clone https://github.com/eco-token/token-router.git
cd token-router
npm install
npm run build
npm run test
```

## Project Structure

```
packages/
  core/         — routing engine (classifier, router, adapters, metrics)
  mcp-server/   — MCP server + CLI wizard
  dashboard/    — Vite + React web UI
```

## Development Workflow

1. Fork the repo and create a feature branch: `git checkout -b feature/my-feature`
2. Make your changes in the relevant package
3. Add or update tests in `packages/core/tests/`
4. Run `npm run test` and `npm run lint` — both must pass
5. Open a PR against `main` with a clear description

## Adding a New Provider

1. Add a new adapter class in `packages/core/src/providers/adapters.ts`
2. Implement the `ProviderAdapter` interface
3. Add it to the `createAdapter()` factory
4. Add cost tables if pricing is known (free = zero cost)
5. Export from `packages/core/src/index.ts`
6. Add tests in `packages/core/tests/`
7. Document in README.md

## Code Style

- TypeScript strict mode — no `any`, no implicit returns
- Prettier for formatting (runs on save if you use VSCode)
- ESLint for linting — `npm run lint`
- Prefer explicit types over inference for public APIs

## Commit Messages

Follow [Conventional Commits](https://www.conventionalcommits.org/):
- `feat: add Gemini adapter`
- `fix: correct cost calculation for cached tokens`
- `docs: update README with Ollama setup`
- `test: add classifier edge case tests`

## Questions?

Open a [GitHub Discussion](https://github.com/eco-token/token-router/discussions) — we're friendly. 🌱
