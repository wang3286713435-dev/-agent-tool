# Agent Bootstrap Guide

This file is written for future agents that download this repository and need to become productive quickly without guessing.

## Purpose

This repository is meant to be usable by three kinds of downstream consumers:

1. A human maintainer who configures environment variables
2. A master agent that orchestrates article generation and publication
3. A future agent that downloads the repository, reads the docs, and turns the project into an active MCP-backed tool

## What to do first

Read these files in order:

1. `README.md`
2. `AGENTS.md`
3. `docs/github-agent-install.md`
4. `docs/master-agent-operating-prompt.md`
5. `docs/company-context-for-agent.md`
6. `docs/mcp-tool-integration.md`
7. `.env.example`

## What this project contains

### Application core

The main application lives in the repository root and exposes:

- HTTP API
- CLI
- article generation pipeline
- review workflow
- WeChat template generation
- WeChat draftbox publishing adapter

### MCP bridge

The native tool bridge is here:

- `plugins/bim-content-agent-mcp/`

This is what allows a master agent to treat the project as a tool provider rather than manually scripting HTTP calls.

### Tool registry entry

The repository-local marketplace file is here:

- `.agents/plugins/marketplace.json`

## What a new agent must wait for

A new agent may understand the project immediately, but it must not pretend the system is production-ready until a human has configured `.env`.

Required human-provided configuration includes:

- MiniMax API key
- DeepSeek fallback key
- WeChat App ID / Secret
- WeChat default thumb media ID
- Chrome profile path if WeChat history import is used

## Minimum startup procedure

### Install

```bash
npm install
cd plugins/bim-content-agent-mcp
npm install
cd ../..
```

Or use the guided initializer:

```bash
npm run init:agent
```

### Configure

```bash
cp .env.example .env
```

Human fills `.env`.

### Start

```bash
npm start
```

### Validate

```bash
curl http://127.0.0.1:4017/agent/status
cd plugins/bim-content-agent-mcp
npm test
```

## How a master agent should use it

### Read before calling

- `docs/master-agent-operating-prompt.md`
- `docs/company-context-for-agent.md`

### Preferred protocol

Use MCP first.

### Preferred tool sequence

1. `bim_agent_status`
2. `bim_agent_capabilities`
3. `bim_agent_wechat_check`
4. `bim_agent_import_wechat_history` if needed
5. `bim_agent_search`
6. `bim_agent_list_topics`
7. `bim_agent_generate_article`
8. `bim_agent_request_review`
9. `bim_agent_review_decision`
10. `bim_agent_generate_template`
11. `bim_agent_publish_draft`

## How the MCP bridge behaves

If the core application is not running and `BIM_AGENT_AUTO_START=true` is present in the plugin env, the MCP bridge attempts to start the app automatically with:

```bash
npm start
```

So a future agent does not need to handcraft the boot path as long as:

- dependencies are installed
- `.env` is configured
- the repo is intact

## What “complete use” means

A future agent can be considered fully onboarded when it can do all of the following:

1. Explain what the project does
2. Explain what secrets/config are still missing
3. Start the core service
4. Validate MCP plugin health
5. Read the master-agent operating prompt
6. Call the native MCP tools in the intended review/publish workflow

## Non-goals

Future agents should not:

- reverse-engineer the project from code alone when onboarding docs exist
- write secrets into version control
- bypass the review state machine
- treat temporary export artifacts as the formal interface
