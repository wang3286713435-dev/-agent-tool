# BIM Content Agent MCP 接入说明

## 目标

将 `bim-content-agent` 这个文章 Agent 通过 MCP 协议接入主 Agent 的工具库，使主 Agent 可以把它当成一个独立的 tool provider 使用，而不需要直接依赖底层 HTTP API 细节。

## 接入形态

- 业务内核：`bim-content-agent` HTTP service
- 工具桥接：repo-local MCP plugin `bim-content-agent-mcp`
- 主 Agent 语义接口：`docs/master-agent-operating-prompt.md`

这三层的职责分工如下：

1. `bim-content-agent`
   - 持有真实业务能力
   - 负责采集、写稿、审核状态机、模板、发布

2. `bim-content-agent-mcp`
   - 把业务能力映射成 MCP tools
   - 暴露 operating prompt / company context 作为 MCP resources
   - 让主 Agent 无需记忆底层 REST 路由

3. `master-agent-operating-prompt.md`
   - 作为主 Agent 的执行协议
   - 规定工作流、边界、审核标准和失败处理策略

## 目录

- MCP 插件根目录：[plugins/bim-content-agent-mcp](/Users/Weishengsu/dev/zhuoyusmart/bim-content-agent/plugins/bim-content-agent-mcp)
- 插件 manifest：[plugins/bim-content-agent-mcp/.codex-plugin/plugin.json](/Users/Weishengsu/dev/zhuoyusmart/bim-content-agent/plugins/bim-content-agent-mcp/.codex-plugin/plugin.json)
- MCP server 配置：[plugins/bim-content-agent-mcp/.mcp.json](/Users/Weishengsu/dev/zhuoyusmart/bim-content-agent/plugins/bim-content-agent-mcp/.mcp.json)
- MCP bridge 实现：[plugins/bim-content-agent-mcp/scripts/mcp-server.mjs](/Users/Weishengsu/dev/zhuoyusmart/bim-content-agent/plugins/bim-content-agent-mcp/scripts/mcp-server.mjs)
- marketplace：[.agents/plugins/marketplace.json](/Users/Weishengsu/dev/zhuoyusmart/bim-content-agent/.agents/plugins/marketplace.json)

## MCP 暴露内容

### Resources

- `bim-agent://docs/master-agent-operating-prompt`
- `bim-agent://docs/company-context`

### Prompt

- `bim-article-module-interface`

### Tools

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

## 主 Agent 推荐调用顺序

1. 先读取 `bim-agent://docs/master-agent-operating-prompt`
2. 然后执行：
   - `bim_agent_status`
   - `bim_agent_capabilities`
   - `bim_agent_wechat_check`
3. 如果历史文章尚未导入：
   - `bim_agent_import_wechat_history`
4. 进入文章工作流：
   - `bim_agent_search`
   - `bim_agent_list_topics`
   - `bim_agent_generate_article`
   - `bim_agent_request_review`
   - `bim_agent_review_decision`
   - `bim_agent_generate_template`
   - `bim_agent_publish_draft`

## 自动启动

MCP bridge 默认会尝试检查 `http://127.0.0.1:4017`。

如果服务未启动，并且 `.mcp.json` 中：

```json
"BIM_AGENT_AUTO_START": "true"
```

则 bridge 会尝试在应用目录执行：

```bash
npm start
```

然后轮询等待服务可用。

## 设计原因

之所以没有把 `bim-content-agent` 直接改写成 MCP-native server，而是保留 HTTP 内核再加 MCP bridge，是因为：

1. HTTP service 更适合作为稳定业务内核
2. MCP 更适合作为主 Agent 工具接入层
3. 两层分离后，升级主业务或升级工具面都更安全
4. 后续如果公司主 Agent 迁移，只需要带走这个 plugin 和应用包

## 后续升级约定

- 新增能力时，优先先扩展 `bim-content-agent` 的 HTTP API
- 再同步扩展 `bim-content-agent-mcp` 的 tool surface
- 主 Agent 的工作边界以 `master-agent-operating-prompt.md` 为准
