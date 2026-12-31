# Dayjar — Project Instructions

Dayjar is a calm, local-first digital Memory Jar for daily mindfulness reflection, AI-generated daily summaries with one reflection question via MCP, and an End-of-Year unsealing review.

## Architecture invariants

- **Zero runtime dependencies**: Pure Node.js ESM (`>= 22.15`, tested on Node 26) using `node:sqlite`, `node:http`, `node:fs`, `node:path`, `node:crypto`, and `node:test`.
- **Single source of truth**: Both the HTTP/PWA server (`src/http-server.mjs`) and the MCP stdio server (`src/mcp-server.mjs`) read and write the same SQLite database (`DAYJAR_DATA_DIR/dayjar.db`, default `~/.dayjar/dayjar.db`).
- **Domain purity**: Keep domain types, validation, date math, rhythm calculation, and `TodayState` transitions in `src/domain.mjs` with zero HTTP/MCP/DOM dependencies.
- **Boundary discipline**: Validate and normalize untrusted input at HTTP and MCP boundaries once; trust domain shapes inside.
- **Bilingual EN/DE**: English is the default language; German (`de`) is a first-class built-in language across the web app, widget endpoint, calendar reminder, and sample memories.

## Verification

- Unit + integration tests (store, HTTP API, MCP stdio JSON-RPC): `npm test`
- Start local server: `npm start` (default `http://127.0.0.1:4180`, configurable via `PORT`, `HOST`, `DAYJAR_DATA_DIR`)
- Run MCP server over stdio: `node src/mcp-server.mjs`

## Design & copy rules

- Follow `DESIGN.md` for color tokens, typography, motion, and responsive/foldable PWA behavior.
- Clean Copy: Every visible string must earn its place. No helper text that restates a label, no marketing fluff, no pre-empting bugs. Understandable without prior context.
