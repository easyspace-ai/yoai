# Workbench Engineering Guide

> **Purpose**: Architecture notes, key patterns, and conventions for LLM agents working on Workbench.

## Repo Layout

```
workbench/
├── backend/              # Go backend (HTTP API, SQLite, WebSocket, RSS poller)
├── web/                  # Vite/React SPA frontend
├── packages/
│   ├── ui/               # @workbench/ui shared component library
│   │   ├── src/
│   │   │   ├── components/chat/  # AI chat components (TurnCard, ResponseCard,
│   │   │   │                     #   UserMessageBubble, SystemMessage, etc.)
│   │   │   ├── markdown/         # Markdown rendering (MarkdownView, CodeBlock)
│   │   │   ├── lib/              # Utilities (cn, tool-parsers, etc.)
│   │   │   └── ... shadcn-style primitives
│   │   └── package.json
│   ├── pi-agent-server/  # Pi AI agent out-of-process server (JSONL over stdio)
│   ├── shared/           # @craft-agent/shared (AI agent logic, config, sessions)
│   ├── core/             # @craft-agent/core (core types, storage)
│   └── session-tools-core/  # @craft-agent/session-tools-core (session tool utilities)
```

## Tooling

- **Package manager**: `pnpm` workspace for frontend (`workbench/web/`), `bun` for pi-agent-server
- **Backend**: Go with Make (`make -C backend test|lint|build`)
- **Frontend**: Vite/React SPA (`make dev-web`)
- **Pi agent**: Bun process spawned by Go backend (`make build-pi`)
- **UI**: Shadcn components via `@workbench/ui`

## Design System

All visual design follows `DESIGN.md`. Key rules:

- **Colors**: OKLCH tokens from `@workbench/ui/globals.css`. Never use raw hex or rgb values.
- **Fonts**: Figtree for UI, Monaspace Neon for code. Loaded via `@workbench/ui/fonts.css`.
- **Components**: Always import from `@workbench/ui`, never from `@/components/ui/*`.
- **Layout**: Panel-first. No decorative cards. Dense lists and tables.

## AI Chat Components (1:1 with Craft)

Chat components live in `packages/ui/src/components/chat/` and are the 1:1 port from Craft's `@craft-agent/ui` chat components.

### Available Components

All exported from `@workbench/ui`:

| Component | Description |
|-----------|-------------|
| `TurnCard` | AI assistant turn with expand/collapse, activities, response |
| `ResponseCard` | AI response with buffering, Copy, Plan Accept |
| `UserMessageBubble` | User message with badges, attachments, queued state |
| `SystemMessage` | System/info/error/warning styled messages |
| `TurnCardActionsMenu` | Dropdown: file changes, turn details |
| `AcceptPlanDropdown` | Accept / Accept & Compact plan dropdown |

### Key Types

- `ActivityItem` - Tool/thinking/intermediate activity with status, timestamps, nesting
- `ResponseContent` - AI response text with streaming metadata
- `TodoItem` - TodoWrite task tracking

### Differences from Craft

- Uses `@tabler/icons-react` (not `lucide-react`)
- No `i18next`; hardcoded Chinese UI text
- No annotation/Island system (Electron only)
- No `InlineExecution` (EditPopover only)
- Uses local `MarkdownView` in `packages/ui/src/markdown/` (not Craft's Markdown)

## Best Practices

### Commit Conventions

Commits **must** follow [Conventional Commits](https://www.conventionalcommits.org/) (`type: description`). Changelog is auto-generated from these via git-cliff (`cliff.toml`).

### Code Quality

- Go lint: `make lint-backend`
- TypeScript lint: `make lint-web`
- Format all: `make fmt`

### Testing

Every code change must include tests for new or changed logic.

- Backend: `*_test.go` files alongside the source
- Frontend: `*.test.ts` files for utility functions, hooks, API clients, and store slices

### Dependency on Craft

Workbench reuses Craft's pure-logic TypeScript packages (`packages/shared/`) as npm workspace dependencies. The key packages:

- `@craft/shared/kb` — Knowledge base engine (file management, graph data, FTS, Obsidian compat)
- `@craft/shared/workflow` — Workflow engine (DAG nodes, expression engine, executor)
- `@craft/shared/feed` — RSS/Atom parser
- `@craft/shared/sources` — Source connector type definitions
- `@craft/shared/agent` — AI SDK integration
- `@craft/shared/sessions` — Session persistence

When modifying Craft shared packages, ensure changes are backwards-compatible with Workbench.

---

## Maintaining This File

This file is read by AI coding agents. If your changes make any section of this file outdated or inaccurate — e.g., you add/remove/rename packages, change architectural patterns, add new adapters, modify store slices, or change conventions — **update the relevant sections of this file as part of the same change**. Keep descriptions concise and factual. Do not add speculative or aspirational content.
