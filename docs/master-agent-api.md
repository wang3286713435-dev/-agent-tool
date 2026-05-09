# 主 Agent 对接说明

本服务把项目 Agent 实现为一个**垂直内容模块**。主 Agent 负责统一编排、审核决策和自动化边界控制；项目 Agent 负责采集、写稿、模板生成、发布执行、自修复与策略调优。

当前版本只聚焦服务号文章主链路，不负责视频号和 SEO 主流程。

## 推荐调用流

1. 查询能力：`GET /agent/capabilities`
2. 查询状态：`GET /agent/status`
3. 读取应用清单：`GET /agent/app-manifest`
4. 查询封装与升级状态：`GET /agent/upgrade/status`
5. 检查 LLM 连通性：`POST /agent/llm/check`
6. 导入历史文章：`POST /runs/import-wechat-history`
7. 触发资讯采集：`POST /runs/search`
6. 检查基础数据：
   - `GET /wechat-articles`
   - `GET /sources`
   - `GET /insights`
   - `GET /topics`
   - `GET /style-profile`
7. 生成服务号文案：`POST /runs/generate-article`
8. 发起审核：`POST /drafts/{id}/review-request`
9. 拉取待审队列：`GET /review-requests?status=open`
10. 回写审核结果：
   - `POST /drafts/{id}/approve`
   - `POST /drafts/{id}/reject`
   - `POST /drafts/{id}/revise`
   - `POST /drafts/{id}/review-decision`
11. 审核通过后生成模板：`POST /drafts/{id}/template`
12. 写入微信草稿箱或生成手动发布包：`POST /drafts/{id}/publish`
13. 查询发布、修复和调优结果：
   - `GET /publish-jobs`
   - `GET /healing-events`
   - `GET /tuning/proposals`
   - `GET /audit-logs`

## 核心资源对象

### StyleProfile

用于约束文案生成与模板渲染，来源于：

- 公司知识库
- 历史服务号文章

典型字段：

```json
{
  "version": "style_profile_xxx",
  "preferred_title_pattern": "从X到Y",
  "section_density": "longform",
  "cta_style": "克制专业",
  "publish_time_hint": "14:47"
}
```

### ReviewRequest

```json
{
  "draft_id": "draft_xxx",
  "content_type": "wechat_article",
  "summary": "内容摘要",
  "source_links": ["https://example.com/source"],
  "company_relevance": "与卓羽智能业务的结合说明",
  "risk_assessment": "风险判断",
  "risk_level": "low",
  "agent_recommendation": "approve",
  "questions_for_master_agent": ["是否认可该选题？"],
  "proposed_publish_time": "Wednesday 10:00 Asia/Shanghai",
  "self_check": {
    "passed": true,
    "notes": ["已包含业务结合段落"]
  },
  "llm_trace": {
    "provider": "openai_compatible",
    "model": "gpt-4.1-mini",
    "fallback_used": false
  }
}
```

### ReviewDecision

```json
{
  "decision": "approve",
  "comments": "审核意见",
  "required_changes": [],
  "risk_level": "low",
  "publish_time": "Wednesday 10:00 Asia/Shanghai",
  "automation_policy_update": null
}
```

`decision` 可选值：

- `approve`
- `revise`
- `reject`
- `auto_publish_allowed`

### HealingEvent

运行时自修复记录，例如：

- LLM 主模型失败后切换降级模型
- 外部搜索失败后回退 mock 资讯源
- 微信草稿箱接口失败后回退 `manual_package`

### StrategyTuningProposal

策略级调优提案，例如：

- 调整 `preferred_publish_time`
- 调整标题风格偏好
- 调整 prompt 版本
- 调整风险阈值

低风险提案可自动生效；中高风险提案等待主 Agent 审批。

## 关键接口

### `GET /agent/status`

返回运行状态、对象计数、LLM 配置状态、最近运行记录、最近修复事件。

### `GET /agent/capabilities`

返回当前 Agent 能力声明，供主 Agent 决定如何编排。

### `GET /agent/app-manifest`

返回应用清单。这里会明确告诉主 Agent：

- 应用版本
- `master-agent-operating-prompt.md` 的绝对路径
- 内置知识源路径
- 可变目录
- 自升级策略

### `GET /agent/upgrade/status`

返回当前应用是否已经完全收口为可迁移 Agent 应用，包括：

- `portable_ready`
- 外部知识源风险
- 缺失知识源
- 自升级能力
- 最近一次升级记录

### `POST /agent/llm/check`

用于确认当前 Agent 是否已经接入真实 LLM，而不是停留在 mock 模式。

请求体可选：

```json
{
  "prompt": "请用一句话说明 BIM 数字化交付为什么必须服务后续运营。"
}
```

### `POST /runs/import-wechat-history`

导入服务号历史文章并刷新 `StyleProfile`。

请求示例：

```json
{
  "publishUrl": "https://mp.weixin.qq.com/cgi-bin/appmsgpublish?sub=list&begin=0&count=10&token=1295437864&lang=zh_CN",
  "articleLimit": 5,
  "hydrateLimit": 3
}
```

### `POST /runs/search`

执行资讯采集、相关性分析、主题生成，并同步刷新 `StyleProfile` 与调优提案。

### `POST /runs/generate-article`

生成服务号文章草稿。支持可选 `topic_id`：

```json
{
  "topic_id": "topic_xxx"
}
```

### `POST /agent/wechat/check`

检查当前微信发布配置是否真的可用。这个接口会实际请求微信 `access_token`，因此能提前发现：

- `AppID/AppSecret` 错误
- 出口 IP 未加入微信白名单
- 微信接口不可达

返回示例：

```json
{
  "wechat_check": {
    "ok": false,
    "mode": "wechat_draft_api",
    "access_token_ok": false,
    "error": "WeChat access_token failed: 40164 invalid ip ... not in whitelist",
    "code": "WECHAT_ACCESS_TOKEN_FAILED",
    "checked_at": "2026-05-06T07:45:01.320Z"
  }
}
```

### `POST /wechat/upload-thumb`

上传一张封面图到微信永久素材库，并返回可直接用于草稿箱的 `media_id`。

请求示例：

```json
{
  "file_path": "/absolute/path/to/cover.jpg",
  "set_as_default": true
}
```

返回对象中：

- `media_id`：用于 `.env` 中的 `WECHAT_DEFAULT_THUMB_MEDIA_ID`
- `url`：微信返回的图片访问地址
- `env_hint`：可直接复制到环境变量里的提示文本

### `POST /drafts/{id}/review-request`

生成一条待审核请求并把草稿状态切到 `reviewing`。

### `POST /drafts/{id}/approve`

将草稿状态切到 `approved`。请求体可带：

```json
{
  "actor": "master_agent",
  "comments": "审核通过"
}
```

### `POST /drafts/{id}/revise`

主 Agent 可以直接回写修改指令：

```json
{
  "actor": "master_agent",
  "instruction": "把开头再收敛一点，增加一段业务落点。"
}
```

### `POST /drafts/{id}/template`

生成品牌化微信模板，输出：

- `content_html`
- `content_markdown`
- `wechat_draft_payload`

### `POST /drafts/{id}/publish`

v1 的自动发布定义为：**自动写入微信草稿箱**。

发布行为分三种模式：

- `wechat_draft_api`
- `manual_package`
- `mock`

如果配置为 `wechat_draft_api` 但缺少凭证或接口失败，且允许降级，则自动回退为 `manual_package`。

### `POST /publish-jobs/{id}/retry`

### `POST /agent/upgrade/check`

检查一个升级包是否与当前应用兼容。

请求示例：

```json
{
  "package_path": "/absolute/path/to/bim-content-agent-0.2.0.tar.gz"
}
```

### `POST /agent/upgrade/apply`

对当前应用执行一次受控升级。升级会：

1. 先备份到 `.upgrade/backups/`
2. 再替换白名单路径
3. 保留 `.env`、`data/`、`exports/`
4. 返回 `restart_required=true`

请求示例：

```json
{
  "package_path": "/absolute/path/to/bim-content-agent-0.2.0.tar.gz",
  "actor": "master_agent"
}
```

对失败或需要重试的发布任务重新发起一次发布。

### `GET /tuning/proposals`

查看当前策略调优提案列表。

### `POST /tuning/{id}/apply`

由主 Agent 显式应用某条调优提案。

### `POST /tuning/{id}/rollback`

回滚某条已经生效的调优提案。

## 状态机

### 草稿状态

- `draft`
- `reviewing`
- `approved`
- `rejected`
- `template_ready`
- `publish_pending`
- `scheduled`
- `failed`

### 发布任务状态

- `draft_created`
- `manual_package_created`
- `failed`

其中：

- `draft_created` 表示微信草稿箱写入成功。
- `manual_package_created` 表示已回退为人工上传包。

## 自动化边界

- 默认所有草稿都必须审核。
- 未审核草稿调用 `publish` 会返回 `409`。
- 未生成模板的草稿调用 `publish` 会返回 `409`。
- 高风险内容必须进入主 Agent / 人工审核。
- 自动发布只到“草稿箱”这一步，不直接公开发布。
- 自我进化只允许作用于策略层，不允许绕过主 Agent 修改高风险规则。

## CLI 与 API 的关系

CLI 是 API 的人工封装层，不定义第二套业务协议。

例如：

- `agent status` -> `GET /agent/status`
- `agent search` -> `POST /runs/search`
- `agent generate-article` -> `POST /runs/generate-article`
- `agent review approve <draft-id>` -> `POST /drafts/{id}/approve`
- `agent publish create <draft-id>` -> `POST /drafts/{id}/publish`
- `agent tuning apply <proposal-id>` -> `POST /tuning/{id}/apply`
