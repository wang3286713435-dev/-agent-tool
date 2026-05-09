# 项目落地推进清单

## 阶段 1：框架稳定

目标：确认项目 Agent 已具备主 Agent 子模块的基本运行条件。

- [x] HTTP API 已可用
- [x] CLI 已可用
- [x] 历史文章导入已可用
- [x] 资讯采集已可用
- [x] 文案生成已可用
- [x] 审核流已可用
- [x] 模板生成已可用
- [x] 发布适配器已可用
- [x] 文档体系开始补齐

## 阶段 2：LLM 真正接入

目标：从 mock 生成切换为真实大模型生成。

待完成：

- [ ] 填写 `MINIMAX_API_KEY`
- [ ] 保留 `OPENAI_API_KEY` 作为 DeepSeek fallback
- [ ] 执行 `agent llm check --json`
- [ ] 验证 `/agent/status` 中 `llm.configured` 为 `true`
- [ ] 验证新草稿 `llm_trace.provider` 不为 `mock`
- [ ] 观察一次失败时的 fallback 记录

## 阶段 3：搜索源增强

目标：把内容源从 mock 为主切换到真实网络资讯为主。

待完成：

- [ ] 填写 `FIRECRAWL_API_KEY`
- [ ] 运行 `agent search --json`
- [ ] 检查 `sourceArticles.provider`
- [ ] 验证高风险词命中逻辑
- [ ] 增加行业站点白名单策略

## 阶段 4：微信草稿箱正式接入

目标：实现真正的“自动发布到草稿箱”。

待完成：

- [ ] 获取服务号 `app_id`
- [ ] 获取 `app_secret`
- [ ] 准备 `thumb_media_id`
- [ ] 配置 `WECHAT_PUBLISH_MODE=wechat_draft_api`
- [ ] 运行模板生成和发布链路
- [ ] 验证 `publish_job.status = draft_created`

## 阶段 5：主 Agent 联调

目标：让主 Agent 真正接管编排与审核。

待完成：

- [ ] 主 Agent 拉取 `GET /agent/capabilities`
- [ ] 主 Agent 拉取 `GET /review-requests?status=open`
- [ ] 主 Agent 回写审批
- [ ] 主 Agent 使用 `PATCH /drafts/{id}` 或 `/revise`
- [ ] 主 Agent 驱动模板生成与发布

## 阶段 6：运营流程固化

目标：形成稳定内容生产节奏。

建议节奏：

- 每日搜索一次
- 每周生成 1-2 篇文章草稿
- 每篇文章保留来源、审核意见、模板版本、发布记录
- 每周复盘一次调优提案

## 当前阻塞项

截至 2026-05-06：

- 真实 LLM 密钥尚未配置
- Firecrawl 真实搜索凭证尚未配置
- 微信草稿箱正式凭证尚未配置
- 状态文件内保留早期实验记录，后续可按需要清理

## 下一步最小闭环

建议按这个顺序推进：

1. 配置真实 LLM
2. 跑 `agent llm check`
3. 配置真实搜索
4. 导入更多历史文章
5. 生成 3 篇真实草稿
6. 人工审核 1 篇
7. 接通微信草稿箱
