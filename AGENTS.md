# Agent Bootstrap

If you are an agent opening this repository for the first time, do not guess. Use this order.

## 1. Read these files first

1. `README.md`
2. `docs/github-agent-install.md`
3. `docs/master-agent-operating-prompt.md`
4. `docs/company-context-for-agent.md`
5. `docs/mcp-tool-integration.md`
6. `.env.example`

## 2. Understand what this repository is

This repository contains a self-contained BIM article agent for Zhuoyu Smart.

It is designed to:

- collect BIM / digital-delivery / smart-building information
- combine it with Zhuoyu Smart company context
- generate branded WeChat service-account articles
- route drafts through review
- generate branded WeChat templates
- write approved content into the WeChat draftbox

## 3. Do not assume secrets are present

Real keys are not committed.

Before claiming the system is fully usable, wait for a human to configure:

- `.env`
- MiniMax / DeepSeek keys
- WeChat credentials
- Chrome profile path if WeChat history import is needed

You may read `.env.example`, but do not fabricate production secrets.

## 4. Installation order

From repository root:

```bash
npm install
cd plugins/bim-content-agent-mcp
npm install
cd ../..
```

If you want the guided path instead of manual steps, use:

```bash
npm run init:agent
```

## 5. Runtime order

1. Human configures `.env`
2. Start the service:

```bash
npm start
```

3. Validate:

```bash
curl http://127.0.0.1:4017/agent/status
cd plugins/bim-content-agent-mcp
npm test
```

## 6. Native tool registration

This repo already includes:

- MCP plugin: `plugins/bim-content-agent-mcp/`
- marketplace: `.agents/plugins/marketplace.json`

The intended outcome is that a master agent loads this repository as an MCP-backed tool provider and calls the tool surface directly.

## 7. Primary tool surface

Use the MCP plugin first. The main tools are:

- `bim_agent_status`
- `bim_agent_capabilities`
- `bim_agent_wechat_check`
- `bim_agent_import_wechat_history`
- `bim_agent_search`
- `bim_agent_list_sources`
- `bim_agent_list_insights`
- `bim_agent_list_topics`
- `bim_agent_generate_article`
- `bim_agent_list_drafts`
- `bim_agent_patch_draft`
- `bim_agent_request_review`
- `bim_agent_review_decision`
- `bim_agent_generate_template`
- `bim_agent_publish_draft`

## 8. If MCP is unavailable

Only fall back to direct HTTP API if MCP tools are temporarily unavailable.

The service base URL is:

```text
http://127.0.0.1:4017
```

## 9. Primary operating contract

Your authoritative operating contract is:

- `docs/master-agent-operating-prompt.md`

Your installation and onboarding contract is:

- `docs/github-agent-install.md`

Your company-context document is:

- `docs/company-context-for-agent.md`

## 10. Behavior boundary

Do not:

- modify secrets without explicit instruction
- edit runtime state files directly
- bypass review state transitions
- treat `exports/` as the integration interface

Prefer:

- MCP tools
- the operating prompt
- the documented review and publish workflow
