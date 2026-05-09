# BIM Content Agent MCP Bridge

This plugin exposes the Zhuoyu Smart BIM Content Agent as MCP tools for a master agent.

## What it does

- Wraps the existing HTTP service at `http://127.0.0.1:4017`
- Exposes high-value article workflow actions as MCP tools
- Exposes the operating interface markdown as MCP resources/prompts
- Optionally auto-starts the BIM agent service if it is not already running

## Main resources

- `bim-agent://docs/master-agent-operating-prompt`
- `bim-agent://docs/company-context`

## Main tools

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

## Environment

- `BIM_AGENT_BASE_URL` defaults to `http://127.0.0.1:4017`
- `BIM_AGENT_AUTO_START=true` will try to start the local service with `npm start`

## Local smoke test

```bash
cd /path/to/bim-content-agent/plugins/bim-content-agent-mcp
npm install
npm test
```
