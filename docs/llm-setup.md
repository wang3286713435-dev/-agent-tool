# LLM 配置说明

## 1. 当前设计

项目 Agent 通过 [llm.js](/Users/Weishengsu/dev/zhuoyusmart/bim-content-agent/src/llm.js) 接入 **OpenAI-compatible** 大模型接口。

当前使用的是 Chat Completions 兼容协议，配置来源优先级如下：

1. 进程环境变量
2. 项目目录 `.env.local`
3. 项目目录 `.env`
4. 工作区目录 `.env.local`
5. 工作区目录 `.env`
6. 默认配置文件

## 2. 推荐配置

推荐先使用 OpenAI 官方接口：

```bash
OPENAI_API_KEY=sk-...
OPENAI_BASE_URL=https://api.openai.com/v1
LLM_MODEL=gpt-5.4-mini
LLM_FALLBACK_MODEL=gpt-4.1-mini
LLM_TIMEOUT_MS=30000
LLM_TEMPERATURE=0.35
```

可选项：

```bash
LLM_MAX_COMPLETION_TOKENS=2200
LLM_REASONING_EFFORT=low
```

如果使用 **MiniMax 作为主模型、DeepSeek 作为 fallback**，建议配置为：

```bash
MINIMAX_API_KEY=你的_minimax_key
MINIMAX_BASE_URL=https://api.minimaxi.com/v1
MINIMAX_MODEL=MiniMax-M2.5-highspeed

OPENAI_API_KEY=你的_deepseek_key
OPENAI_BASE_URL=https://api.deepseek.com/v1
LLM_MODEL=deepseek-v4-flash
LLM_FALLBACK_MODEL=deepseek-v4-flash
LLM_TIMEOUT_MS=30000
LLM_TEMPERATURE=0.35
```

说明：

- 中国区优先使用 `https://api.minimaxi.com/v1`
- 国际区使用 `https://api.minimax.io/v1`

## 3. 配置文件

项目已经提供：

- [.env.example](/Users/Weishengsu/dev/zhuoyusmart/bim-content-agent/.env.example)

如需本地启用真实 LLM，只需在项目目录放置 `.env` 或 `.env.local` 并填写密钥。

## 4. 快速验证

启动服务后执行：

```bash
node /Users/Weishengsu/dev/zhuoyusmart/bim-content-agent/src/cli.js llm check --json
```

或直接调 API：

```bash
curl -X POST http://127.0.0.1:4017/agent/llm/check \
  -H 'content-type: application/json' \
  -d '{"prompt":"请用一句话说明 BIM 数字化交付为什么必须服务后续运营。"}'
```

返回含义：

- `configured: true` 说明已检测到真实 LLM 配置
- `ok: true` 说明真实远程调用成功
- `ok: false` 且 `provider: mock` 说明当前仍在 mock 模式

## 5. 当前接入点

LLM 目前用于：

- 资讯洞察分析
- 选题聚合
- 文章生成
- 发布前自检
- 连通性检查

## 6. 模型建议

对于当前项目：

- `gpt-5.4-mini`：推荐默认模型，适合成本、速度、质量平衡
- `gpt-4.1-mini`：可作为降级模型
- 更高成本但更强推理需求时，可升级到更高能力模型

## 7. 异常与回退

如果发生以下情况：

- API Key 缺失
- 模型不可用
- 网络超时
- 返回格式异常

系统会自动尝试：

1. 切换 fallback model / fallback provider
2. 记录 `HealingEvent`
3. 回退 mock 内容生成，保证链路不中断

## 8. 配置完成定义

只有同时满足以下条件，才算真实 LLM 已完成落地：

- `.env` 中存在有效 `OPENAI_API_KEY`
- 如使用 MiniMax 主模型，还需存在有效 `MINIMAX_API_KEY`
- `agent llm check --json` 返回 `configured: true`
- 同时返回 `ok: true`
- 新生成的草稿 `llm_trace.provider` 不为 `mock`
