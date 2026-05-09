# BIM 内容项目 Agent v1 设计文档

## 1. 设计原则

- 项目 Agent 是主 Agent 的一个模块，不是单体后台产品。
- 机器接口优先，统一走 HTTP API。
- 人工运维优先走 CLI，不引入前端复杂度。
- 内容生产必须可审核、可追踪、可回退。
- LLM 只是能力层，不直接突破治理边界。

## 2. 总体架构

```mermaid
flowchart LR
  A["主 Agent"] --> B["项目 Agent API"]
  C["CLI"] --> B
  B --> D["历史文章导入"]
  B --> E["资讯采集"]
  B --> F["LLM Runtime"]
  B --> G["审核与状态机"]
  B --> H["模板生成"]
  B --> I["发布适配器"]
  D --> J["JSON State Store"]
  E --> J
  F --> J
  G --> J
  H --> J
  I --> J
```

## 3. 模块划分

### 3.1 API 层

文件：

- [api.js](/Users/Weishengsu/dev/zhuoyusmart/bim-content-agent/src/api.js)

职责：

- 暴露主 Agent 可调用接口
- 管理请求校验、状态切换、对象查询
- 提供 LLM 健康检查

### 3.2 CLI 层

文件：

- [cli.js](/Users/Weishengsu/dev/zhuoyusmart/bim-content-agent/src/cli.js)

职责：

- 封装人工常用运维动作
- 支持 JSON 输出，方便脚本化调用

### 3.3 配置与环境层

文件：

- [config.js](/Users/Weishengsu/dev/zhuoyusmart/bim-content-agent/src/config.js)
- [env.js](/Users/Weishengsu/dev/zhuoyusmart/bim-content-agent/src/env.js)
- [default-config.json](/Users/Weishengsu/dev/zhuoyusmart/bim-content-agent/config/default-config.json)

职责：

- 加载默认配置
- 合并环境变量
- 读取 `.env` / `.env.local`

### 3.4 LLM Runtime

文件：

- [llm.js](/Users/Weishengsu/dev/zhuoyusmart/bim-content-agent/src/llm.js)

职责：

- 对接 OpenAI-compatible Chat Completions
- 支持主模型与降级模型
- 提供 `completeText`、`completeJson`、`checkConnection`
- 输出统一 `llm_trace`

### 3.5 采集与内容理解

文件：

- [search.js](/Users/Weishengsu/dev/zhuoyusmart/bim-content-agent/src/search.js)
- [wechat-history.js](/Users/Weishengsu/dev/zhuoyusmart/bim-content-agent/src/wechat-history.js)
- [knowledge.js](/Users/Weishengsu/dev/zhuoyusmart/bim-content-agent/src/knowledge.js)
- [insights.js](/Users/Weishengsu/dev/zhuoyusmart/bim-content-agent/src/insights.js)
- [style-profile.js](/Users/Weishengsu/dev/zhuoyusmart/bim-content-agent/src/style-profile.js)

职责：

- 导入历史服务号文章
- 搜索行业资讯
- 构建 `Insight`
- 构建 `TopicCandidate`
- 构建 `StyleProfile`

### 3.6 内容生成

文件：

- [content.js](/Users/Weishengsu/dev/zhuoyusmart/bim-content-agent/src/content.js)

职责：

- 生成服务号文章草稿
- 生成自检结论
- 接收主 Agent 修订意见

### 3.7 审核与治理

文件：

- [review.js](/Users/Weishengsu/dev/zhuoyusmart/bim-content-agent/src/review.js)
- [tuning.js](/Users/Weishengsu/dev/zhuoyusmart/bim-content-agent/src/tuning.js)

职责：

- 构建 `ReviewRequest`
- 构建 `ReviewDecision`
- 管理调优提案与回滚

### 3.8 模板与发布

文件：

- [template.js](/Users/Weishengsu/dev/zhuoyusmart/bim-content-agent/src/template.js)
- [publisher.js](/Users/Weishengsu/dev/zhuoyusmart/bim-content-agent/src/publisher.js)

职责：

- 渲染品牌化微信图文模板
- 组装 `wechat_draft_payload`
- 对接微信草稿箱接口
- 失败时回退 `manual_package`

### 3.9 状态持久化

文件：

- [store.js](/Users/Weishengsu/dev/zhuoyusmart/bim-content-agent/src/store.js)

职责：

- 使用 JSON 文件持久化状态
- 保存草稿、审核、发布、调优、修复、运行日志

## 4. 关键数据对象

### 4.1 SourceArticle

- 外部资讯原始记录

### 4.2 WechatArticle

- 服务号历史文章记录

### 4.3 StyleProfile

- 文风、标题偏好、CTA 风格、发布时间偏好

### 4.4 Insight

- 对外部资讯的业务相关性解读

### 4.5 TopicCandidate

- 可用于服务号文章的候选选题

### 4.6 Draft

- 当前版本主要是 `wechat_article`

### 4.7 ReviewRequest / ReviewDecision

- 主 Agent 协同审核对象

### 4.8 PublishJob

- 草稿箱写入任务或手动发布包生成任务

### 4.9 HealingEvent

- 自修复事件

### 4.10 StrategyTuningProposal

- 策略调优对象

## 5. 状态机

### 5.1 草稿状态

`draft -> reviewing -> approved/rejected -> template_ready -> publish_pending/scheduled/failed`

### 5.2 发布状态

- `draft_created`
- `manual_package_created`
- `failed`

## 6. LLM 设计

### 6.1 设计目标

- 接入真实大模型
- 不破坏 OpenAI-compatible 兼容性
- 无凭证时仍可本地跑通
- 每次调用都可追踪

### 6.2 当前调用点

- `insight_analysis`
- `topic_selection`
- `wechat_article_generation`
- `wechat_article_self_check`
- `llm_health_check`

### 6.3 降级策略

1. 主模型失败
2. 尝试降级模型或降级供应商
3. 再失败则退回 mock
4. 记录 `HealingEvent`

## 7. 自修复与自我进化边界

### 7.1 自修复

- 搜索回退 mock
- LLM 回退 mock 或 fallback model
- 模板回退 fallback template
- 发布回退 `manual_package`

### 7.2 自我进化

只允许策略层：

- prompt 版本
- 标题偏好
- 发布时间偏好
- 风险阈值

不允许：

- 自动改代码
- 自动改表结构
- 自动越过审核

## 8. 已知约束

- 当前持久化使用 JSON 文件，不适合高并发实例部署
- 微信草稿箱写入依赖正式服务号凭证和封面 `thumb_media_id`
- 当前仍保留 video/SEO 代码，但不属于 v1 主链路

## 9. 后续演进方向

- 状态存储切换到 SQLite / Postgres
- 迁移到 Responses API 或更高级 Agent Runtime
- 引入真实搜索源白名单
- 增加更细粒度的审核策略
