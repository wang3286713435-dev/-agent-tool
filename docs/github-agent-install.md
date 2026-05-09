# GitHub 仓库安装与 Agent 原生接入

本文件面向两类使用者：

1. 人类维护者：把本项目推到 GitHub，并在另一台电脑上安装
2. 主 Agent / 新 Agent：下载仓库后，阅读文档、等待 `.env` 配置完成、理解如何启动，并把该项目作为原生 MCP tool 使用

## 仓库设计目标

这个仓库是**单仓自包含**的：

- 应用内核在仓库根目录
- MCP 插件内置在 `plugins/bim-content-agent-mcp/`
- marketplace 内置在 `.agents/plugins/marketplace.json`
- 主 Agent 对接接口固定为 `docs/master-agent-operating-prompt.md`

因此，另一个 Agent 只要拿到这一个仓库，就应该能理解：

1. 这是一个什么项目
2. 需要哪些环境变量
3. 如何启动服务
4. 如何把它装进工具库
5. 调用顺序是什么

## 目标机安装步骤

### 1. 下载仓库

```bash
git clone <your-github-repo-url>
cd bim-content-agent
```

### 2. 安装应用依赖

```bash
npm install
```

### 3. 安装 MCP 插件依赖

```bash
cd plugins/bim-content-agent-mcp
npm install
cd ../..
```

如果你希望一条命令完成“补 `.env` 模板、安装插件依赖、启动服务、验证插件”这一整套流程，直接运行：

```bash
npm run init:agent
```

### 4. 配置环境变量

```bash
cp .env.example .env
```

然后由人类维护者填写 `.env`。

至少需要检查这些项：

- `MINIMAX_API_KEY`
- `OPENAI_API_KEY`
- `WECHAT_APP_ID`
- `WECHAT_APP_SECRET`
- `WECHAT_DEFAULT_THUMB_MEDIA_ID`
- `CHROME_USER_DATA_DIR`
- `CHROME_PROFILE`

## 启动应用

```bash
npm start
```

如果 `.env` 已经填好，`npm run init:agent` 也会自动尝试完成启动和健康检查。

默认端口：

```text
http://127.0.0.1:4017
```

## 验证服务

```bash
curl http://127.0.0.1:4017/agent/status
```

## 验证 MCP 插件

```bash
cd plugins/bim-content-agent-mcp
npm test
```

这一步会验证：

- MCP server 能启动
- tools 能列出
- resources 能读取
- prompt 能加载

## 主 Agent 如何接入

主 Agent 应优先读取：

- `docs/master-agent-operating-prompt.md`
- `docs/company-context-for-agent.md`
- `docs/mcp-tool-integration.md`

主 Agent 的 tool 接入点在：

- `.agents/plugins/marketplace.json`

MCP 插件的自动启动逻辑：

- 如果主 Agent 调用 tool 时 `bim-content-agent` 尚未启动
- 并且 `plugins/bim-content-agent-mcp/.mcp.json` 中启用了：
  - `BIM_AGENT_AUTO_START=true`
- 那么 bridge 会自动执行仓库根目录的：
  - `npm start`

## 新 Agent 的最小理解路径

一个全新的 Agent 下载仓库后，最少应按以下顺序理解项目：

1. `README.md`
2. `docs/master-agent-operating-prompt.md`
3. `docs/company-context-for-agent.md`
4. `docs/mcp-tool-integration.md`
5. `.env.example`

这样它就能知道：

- 项目做什么
- 公司是谁
- 工具怎么接
- 环境变量需要什么
- 该如何成为主 Agent 的 tool

## 何谓“原生 tool”

在这个仓库里，“原生 tool” 的含义是：

- 主 Agent 不需要手写 HTTP 请求流程
- 只要加载 MCP plugin
- 就能直接调用：
  - `bim_agent_status`
  - `bim_agent_search`
  - `bim_agent_generate_article`
  - `bim_agent_request_review`
  - `bim_agent_review_decision`
  - `bim_agent_generate_template`
  - `bim_agent_publish_draft`

## 迁移后需要人工确认的唯一事项

新 Agent 自己不能替你填写真实密钥，所以：

- 仓库可以下载
- 文档可以阅读
- 插件可以安装
- 服务可以启动
- 但 `.env` 仍需你配置

当 `.env` 配好后，主 Agent 就应能通过 MCP 方式把它视为工具库里的原生 tool。
