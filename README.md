# BIM 内容项目 Agent v1

这是卓羽智能的 BIM 内容项目 Agent。当前版本定位是 **主 Agent 可调用的垂直内容模块**，不做前端后台，统一通过 **HTTP API + CLI** 运行。

当前主链路：

**历史文章导入 -> 资讯采集 -> LLM 生成文案 -> 主 Agent 审核 -> 品牌化微信模板生成 -> 自动写入微信草稿箱**

当前应用已进一步收口为一个 **可迁移 Agent 应用**：

- `docs/master-agent-operating-prompt.md` 作为主 Agent 固定对接接口
- `agent-app.manifest.json` 作为应用清单
- `npm run package:app` 可直接打包迁移
- `upgrade` 接口和 CLI 支持受控升级
- `plugins/bim-content-agent-mcp` 可将应用以 MCP tools 形式接入主 Agent 工具库
- `.agents/plugins/marketplace.json` 已内置，便于仓库下载后直接注册工具

当前文章目标标准：

- 正文长度：`1500-2000` 字
- 风格：专业、克制、工程可信、面向客户理解
- 视觉：蓝白科技风、系统感更强、信息密度更高，但不做营销海报风

## 这版已经具备什么

- 主 Agent HTTP API
- CLI 运维入口
- 微信服务号历史文章导入
- BIM 行业资讯采集
- 公司知识库读取
- `StyleProfile` 风格归纳
- OpenAI-compatible LLM Runtime
- 文章生成与发布前自检
- 品牌化微信图文模板
- 微信草稿箱发布适配器
- 运行时自修复 `HealingEvent`
- 策略调优 `StrategyTuningProposal`

## 这版不做什么

- 不做前端后台
- 不做视频号主链路
- 不做官网 SEO 主链路
- 不做自动公开发布
- 不做代码级自我修改

## 文档导航

- Agent bootstrap：[AGENTS.md](/Users/Weishengsu/dev/zhuoyusmart/bim-content-agent/AGENTS.md)
- 需求文档：[docs/requirements-v1.md](/Users/Weishengsu/dev/zhuoyusmart/bim-content-agent/docs/requirements-v1.md)
- 设计文档：[docs/system-design-v1.md](/Users/Weishengsu/dev/zhuoyusmart/bim-content-agent/docs/system-design-v1.md)
- 主 Agent API：[docs/master-agent-api.md](/Users/Weishengsu/dev/zhuoyusmart/bim-content-agent/docs/master-agent-api.md)
- 主 Agent 交接手册：[docs/master-agent-article-module-handoff.md](/Users/Weishengsu/dev/zhuoyusmart/bim-content-agent/docs/master-agent-article-module-handoff.md)
- 主 Agent 操作提示词：[docs/master-agent-operating-prompt.md](/Users/Weishengsu/dev/zhuoyusmart/bim-content-agent/docs/master-agent-operating-prompt.md)
- Agent 完整上手说明：[docs/agent-bootstrap.md](/Users/Weishengsu/dev/zhuoyusmart/bim-content-agent/docs/agent-bootstrap.md)
- MCP 工具接入说明：[docs/mcp-tool-integration.md](/Users/Weishengsu/dev/zhuoyusmart/bim-content-agent/docs/mcp-tool-integration.md)
- GitHub 安装与 Agent 原生接入：[docs/github-agent-install.md](/Users/Weishengsu/dev/zhuoyusmart/bim-content-agent/docs/github-agent-install.md)
- 公司业务全景上下文：[docs/company-context-for-agent.md](/Users/Weishengsu/dev/zhuoyusmart/bim-content-agent/docs/company-context-for-agent.md)
- 应用封装与迁移：[docs/agent-app-packaging.md](/Users/Weishengsu/dev/zhuoyusmart/bim-content-agent/docs/agent-app-packaging.md)
- LLM 配置：[docs/llm-setup.md](/Users/Weishengsu/dev/zhuoyusmart/bim-content-agent/docs/llm-setup.md)
- 落地清单：[docs/rollout-plan.md](/Users/Weishengsu/dev/zhuoyusmart/bim-content-agent/docs/rollout-plan.md)

## 目录结构

```text
bim-content-agent/
├── config/
├── data/
├── docs/
├── exports/
├── references/
├── scripts/
├── src/
└── test/
```

核心代码：

- API：[src/api.js](/Users/Weishengsu/dev/zhuoyusmart/bim-content-agent/src/api.js)
- CLI：[src/cli.js](/Users/Weishengsu/dev/zhuoyusmart/bim-content-agent/src/cli.js)
- LLM Runtime：[src/llm.js](/Users/Weishengsu/dev/zhuoyusmart/bim-content-agent/src/llm.js)
- 配置：[src/config.js](/Users/Weishengsu/dev/zhuoyusmart/bim-content-agent/src/config.js)
- 历史文章导入：[src/wechat-history.js](/Users/Weishengsu/dev/zhuoyusmart/bim-content-agent/src/wechat-history.js)
- 模板生成：[src/template.js](/Users/Weishengsu/dev/zhuoyusmart/bim-content-agent/src/template.js)
- 发布适配器：[src/publisher.js](/Users/Weishengsu/dev/zhuoyusmart/bim-content-agent/src/publisher.js)
- 应用清单：[agent-app.manifest.json](/Users/Weishengsu/dev/zhuoyusmart/bim-content-agent/agent-app.manifest.json)
- 打包器：[src/packaging.js](/Users/Weishengsu/dev/zhuoyusmart/bim-content-agent/src/packaging.js)
- 升级器：[src/upgrade.js](/Users/Weishengsu/dev/zhuoyusmart/bim-content-agent/src/upgrade.js)

## 品牌与设计资料

为便于后续把项目封装成独立 agent 应用，设计与上下文资料已经拷贝进项目工作区：

- [references/brand/DESIGN_SYSTEM.md](/Users/Weishengsu/dev/zhuoyusmart/bim-content-agent/references/brand/DESIGN_SYSTEM.md)
- [references/brand/PROJECT_CONTEXT.md](/Users/Weishengsu/dev/zhuoyusmart/bim-content-agent/references/brand/PROJECT_CONTEXT.md)
- [references/brand/WEBSITE_DESIGN_GUIDE.md](/Users/Weishengsu/dev/zhuoyusmart/bim-content-agent/references/brand/WEBSITE_DESIGN_GUIDE.md)

这些文件已经接入 `knowledge_paths`，会参与：

- 风格归纳 `StyleProfile`
- 文章生成
- 封面 prompt 生成
- 微信模板渲染

此外，公司业务资料快照现在统一进入：

- [references/company-knowledge/README.md](/Users/Weishengsu/dev/zhuoyusmart/bim-content-agent/references/company-knowledge/README.md)

同步命令：

```bash
npm run knowledge:sync
```

## 运行

```bash
cd /Users/Weishengsu/dev/zhuoyusmart/bim-content-agent
npm test
npm start
```

初始化新环境时，推荐直接执行：

```bash
npm run init:agent
```

如果 `.env` 还不存在，脚本会自动从 `.env.example` 生成并提示你补齐配置；如果 `.env` 已经填好，脚本会安装 MCP 插件依赖、尝试拉起服务并验证插件健康。

默认地址：

```text
http://localhost:4017
```

## CLI

可以直接运行：

```bash
node /Users/Weishengsu/dev/zhuoyusmart/bim-content-agent/src/cli.js status --json
```

`status` 会直接返回当前落地就绪度，包括：

- `readiness.llm`
- `readiness.search`
- `readiness.wechat_history`
- `readiness.wechat_publish`
- `readiness.production_ready`

如果要安装到当前环境 PATH，可在项目目录执行：

```bash
npm link
agent status --json
```

支持的命令：

```text
agent status
agent llm check
agent wechat check
agent wechat upload-thumb <file-path>
agent import-wechat-history
agent search
agent generate-article
agent list drafts|topics|sources|wechat-articles|publish-jobs|tuning
agent review request|approve|reject|revise <draft-id>
agent template generate <draft-id>
agent publish create <draft-id>
agent publish retry <job-id>
agent app manifest
agent package create
agent upgrade status
agent upgrade check <package-path>
agent upgrade apply <package-path>
agent tuning list
agent tuning apply|rollback <proposal-id>
```

## 封装、迁移、升级

查看应用清单：

```bash
node src/cli.js app manifest --json
```

检查当前是否已经完全收口：

```bash
node src/cli.js upgrade status --json
```

构建可迁移应用包：

```bash
npm run package:app
```

如果要连当前 `data/` 一起打包但不带历史导出文件，默认行为已经如此；如果要连 `exports/` 一起带走：

```bash
node src/cli.js package create --with-exports true --json
```

应用清单中已经将 [docs/master-agent-operating-prompt.md](/Users/Weishengsu/dev/zhuoyusmart/bim-content-agent/docs/master-agent-operating-prompt.md) 固定为主 Agent 对接接口。迁移后的主 Agent 只需要继续读取这份文件，并调用目标实例的 HTTP API。

## LLM 快速配置

项目已支持从以下位置读取环境配置：

- 项目目录 `.env.local`
- 项目目录 `.env`
- 工作区目录 `.env.local`
- 工作区目录 `.env`
- 当前 shell 环境变量

模板文件：

- [.env.example](/Users/Weishengsu/dev/zhuoyusmart/bim-content-agent/.env.example)

推荐先使用 OpenAI 官方接口：

```bash
OPENAI_API_KEY=sk-...
OPENAI_BASE_URL=https://api.openai.com/v1
LLM_MODEL=gpt-5.4-mini
LLM_FALLBACK_MODEL=gpt-4.1-mini
LLM_TIMEOUT_MS=60000
LLM_TEMPERATURE=0.35
```

如果使用 **MiniMax 作为主模型、DeepSeek 作为 fallback**，建议写成：

```bash
MINIMAX_API_KEY=你的_minimax_key
MINIMAX_BASE_URL=https://api.minimaxi.com/v1
MINIMAX_MODEL=MiniMax-M2.5-highspeed

OPENAI_API_KEY=你的_deepseek_key
OPENAI_BASE_URL=https://api.deepseek.com/v1
LLM_MODEL=deepseek-v4-flash
LLM_FALLBACK_MODEL=deepseek-v4-flash
LLM_TIMEOUT_MS=60000
LLM_TEMPERATURE=0.35
```

如果要让服务号封面图也全自动生成，并使用 OpenAI，请补这一组：

```bash
OPENAI_IMAGE_ENABLED=true
OPENAI_IMAGE_AUTO_WECHAT_COVER=true
OPENAI_IMAGE_API_KEY=你的_openai_key
OPENAI_IMAGE_BASE_URL=https://api.openai.com/v1
OPENAI_IMAGE_MODEL=gpt-image-2
OPENAI_IMAGE_SIZE=1536x1024
OPENAI_IMAGE_QUALITY=medium
OPENAI_IMAGE_BACKGROUND=opaque
OPENAI_IMAGE_OUTPUT_FORMAT=png
```

如果想试试 **MiniMax 图像生成**，可以改成：

```bash
IMAGE_GENERATION_PROVIDER=minimax
IMAGE_GENERATION_ENABLED=true
OPENAI_IMAGE_AUTO_WECHAT_COVER=true
MINIMAX_IMAGE_API_KEY=你的_minimax_key
MINIMAX_IMAGE_BASE_URL=https://api.minimaxi.com/v1
MINIMAX_IMAGE_MODEL=image-01
IMAGE_GENERATION_ASPECT_RATIO=16:9
IMAGE_GENERATION_RESPONSE_FORMAT=base64
MINIMAX_IMAGE_PROMPT_OPTIMIZER=true
```

启动服务后检查：

```bash
node src/cli.js llm check --json
node src/cli.js wechat check --json
npm run llm:check
```

如果返回 `configured: true` 且 `ok: true`，说明主模型已接通；主模型失败时会自动尝试 DeepSeek fallback。

如果你使用的是中国区 MiniMax Open Platform，优先使用 `https://api.minimaxi.com/v1`；国际环境再使用 `https://api.minimax.io/v1`。
对于长文生成，MiniMax 建议把 `LLM_TIMEOUT_MS` 设为 `60000`，避免 30 秒超时后误触发 fallback。

## 微信服务号配置

真实写入草稿箱前，需要准备：

```bash
WECHAT_PUBLISH_MODE=wechat_draft_api
WECHAT_APP_ID=wx...
WECHAT_APP_SECRET=...
WECHAT_DEFAULT_THUMB_MEDIA_ID=MEDIA_ID
WECHAT_PUBLISH_API_BASE_URL=https://api.weixin.qq.com
```

如果没有正式凭证，系统会自动降级为 `manual_package`。

建议先跑一遍：

```bash
node src/cli.js wechat check --json
```

如果这里返回 `invalid ip ... not in whitelist`，说明代码和凭证都没问题，但当前服务器出口 IP 还没加入微信公众平台白名单。这个场景下，自动封面上传和草稿箱发布都会被微信拦住。

如果你已经填好了 `WECHAT_APP_ID` 和 `WECHAT_APP_SECRET`，可以直接上传一张封面图并拿到默认封面素材 ID：

```bash
node src/cli.js wechat upload-thumb /绝对路径/cover.jpg --json
```

成功后会返回：

- `media_id`
- `url`
- `env_hint`

其中 `media_id` 就是 `WECHAT_DEFAULT_THUMB_MEDIA_ID`。默认会同时写入当前运行配置，后续发布可以直接复用。

如果你已经配置了图像生成密钥，并且 `OPENAI_IMAGE_AUTO_WECHAT_COVER=true`，系统会在生成模板时自动：

1. 调用当前配置的图像模型（OpenAI `gpt-image-2` 或 MiniMax `image-01`）生成 BIM 相关文章封面图
2. 自动上传到微信永久素材库
3. 自动把返回的 `thumb_media_id` 写入草稿 payload

这样即使没有手工维护 `WECHAT_DEFAULT_THUMB_MEDIA_ID`，只要微信凭证齐全，也能走全自动封面链路。

补充说明：项目现在不会再把 `LLM API Key`、`fallback key`、`微信 AppSecret` 这类敏感字段持久化到 `data/state.json`，落盘时会自动置空，运行时再从 `.env` 重新注入。

## 核心 API

- `GET /agent/status`
- `GET /agent/capabilities`
- `POST /agent/llm/check`
- `POST /agent/wechat/check`
- `POST /agent/config`
- `POST /wechat/upload-thumb`
- `POST /runs/import-wechat-history`
- `POST /runs/search`
- `POST /runs/generate-article`
- `GET /wechat-articles`
- `GET /sources`
- `GET /insights`
- `GET /topics`
- `GET /style-profile`
- `GET /drafts`
- `GET /review-requests`
- `GET /publish-jobs`
- `GET /healing-events`
- `GET /tuning/proposals`
- `GET /audit-logs`
- `PATCH /drafts/{id}`
- `POST /drafts/{id}/review-request`
- `POST /drafts/{id}/approve`
- `POST /drafts/{id}/reject`
- `POST /drafts/{id}/revise`
- `POST /drafts/{id}/review-decision`
- `POST /drafts/{id}/template`
- `POST /drafts/{id}/publish`
- `POST /publish-jobs/{id}/retry`
- `POST /jobs/{id}/pause`
- `POST /jobs/{id}/resume`
- `POST /tuning/{id}/apply`
- `POST /tuning/{id}/rollback`

## 快速试用

### 1. 检查 LLM

```bash
node src/cli.js llm check --json
```

### 2. 导入历史文章

```bash
node src/cli.js import-wechat-history \
  --publish-url "https://mp.weixin.qq.com/cgi-bin/appmsgpublish?sub=list&begin=0&count=10&token=1295437864&lang=zh_CN" \
  --article-limit 5 \
  --hydrate-limit 3 \
  --json
```

### 3. 采集资讯

```bash
node src/cli.js search --json
```

### 4. 生成文章草稿

```bash
node src/cli.js generate-article --json
```

### 5. 发起审核并批准

```bash
node src/cli.js review request <draft-id> --json
node src/cli.js review approve <draft-id> --comments "审核通过" --json
```

### 6. 生成模板并发布

```bash
node src/cli.js template generate <draft-id> --json
node src/cli.js publish create <draft-id> --json
```

## 模板与发布产物

模板目录：

```text
/Users/Weishengsu/dev/zhuoyusmart/bim-content-agent/exports/wechat-templates
```

发布包目录：

```text
/Users/Weishengsu/dev/zhuoyusmart/bim-content-agent/exports/publish-packages
```

对于微信服务号文章：

- 只有 `template_ready` 的草稿才能发布
- 成功写入微信草稿箱后，发布任务状态为 `draft_created`
- 同时草稿状态会变为 `publish_pending`
- 如果接口失败且允许降级，则生成 `manual_package_created`
- 如果返回 `thumb_media_id is required for WeChat draft creation`，请补齐 `.env` 中的 `WECHAT_DEFAULT_THUMB_MEDIA_ID`

## 数据与配置

- 默认配置：[config/default-config.json](/Users/Weishengsu/dev/zhuoyusmart/bim-content-agent/config/default-config.json)
- 运行状态：[data/state.json](/Users/Weishengsu/dev/zhuoyusmart/bim-content-agent/data/state.json)
- 环境模板：[.env.example](/Users/Weishengsu/dev/zhuoyusmart/bim-content-agent/.env.example)

默认知识库来源：

- `../PROJECT_CONTEXT.md`
- `../DESIGN_SYSTEM.md`
- `../官网/WEBSITE_DESIGN_GUIDE.md`
- `../项目成果归档`

## 自动化边界

v1 坚持“先审后发”：

- 未审核草稿不能生成模板
- 未生成模板的草稿不能发布
- 高风险内容不能绕过主 Agent / 人工审核
- 自动发布的定义是“自动写入微信草稿箱”

## 当前落地状态

这版框架已经能跑通完整链路，但要进入真实生产使用，还需要继续完成三项配置：

1. 真实 LLM Key
2. 真实搜索凭证
3. 微信草稿箱正式凭证

建议先跑一遍：

```bash
node src/cli.js status --json
```

当 `readiness.production_ready=true` 时，说明这套文章 Agent 已具备真实生产发布所需的核心配置条件。

建议直接按 [docs/rollout-plan.md](/Users/Weishengsu/dev/zhuoyusmart/bim-content-agent/docs/rollout-plan.md) 往下推进。
