# BIM Content Agent 封装与迁移

本文件描述 `bim-content-agent` 如何被收口成一个可迁移的 Agent 应用，以及后续如何做受控升级。

## 收口原则

- `docs/master-agent-operating-prompt.md` 是主 Agent 的固定对接接口。
- 主 Agent 只通过 HTTP API 调用内容能力。
- 人工运维通过 CLI 完成。
- 公司知识默认内置在应用内的 `references/company-knowledge/`，不依赖外部目录。
- 运行态与发布产物放在可变目录中，升级时默认保留。

## 关键文件

- 应用清单：[agent-app.manifest.json](/Users/Weishengsu/dev/zhuoyusmart/bim-content-agent/agent-app.manifest.json)
- 主 Agent 对接 Prompt：[docs/master-agent-operating-prompt.md](/Users/Weishengsu/dev/zhuoyusmart/bim-content-agent/docs/master-agent-operating-prompt.md)
- 主 Agent 人类交接协议：[docs/master-agent-article-module-handoff.md](/Users/Weishengsu/dev/zhuoyusmart/bim-content-agent/docs/master-agent-article-module-handoff.md)
- 打包脚本：[scripts/package-agent-app.mjs](/Users/Weishengsu/dev/zhuoyusmart/bim-content-agent/scripts/package-agent-app.mjs)
- 公司知识同步脚本：[scripts/sync-company-knowledge.mjs](/Users/Weishengsu/dev/zhuoyusmart/bim-content-agent/scripts/sync-company-knowledge.mjs)

## 迁移前准备

1. 同步公司知识快照：
   ```bash
   cd /Users/Weishengsu/dev/zhuoyusmart/bim-content-agent
   npm run knowledge:sync
   ```
2. 检查应用封装状态：
   ```bash
   node src/cli.js upgrade status --json
   ```
3. 构建可迁移包：
   ```bash
   npm run package:app
   ```

## 输出产物

默认会在 `dist/` 下生成：

- `bim-content-agent-<version>/`
- `bim-content-agent-<version>.tar.gz`

默认包含：

- `src/`
- `config/`
- `docs/`
- `references/`
- `scripts/`
- `test/`
- `data/`
- `agent-app.manifest.json`
- `.env.example`
- `Dockerfile`

默认不包含：

- `.env`
- `exports/`
- `.upgrade/`

## 自升级边界

支持的升级方式是 **release bundle apply**：

- 输入一个目录包或 `.tar.gz` 升级包
- 先在 `.upgrade/backups/` 做备份
- 再替换白名单路径
- 保留 `.env`、`data/`、`exports/`
- 升级完成后需要重启服务

不支持：

- 运行时自由改源码
- 跳过备份直接覆盖
- 通过导出文件夹做“假升级”

## CLI

```bash
node src/cli.js app manifest --json
node src/cli.js package create --json
node src/cli.js upgrade status --json
node src/cli.js upgrade check /绝对路径/bim-content-agent-0.2.0.tar.gz --json
node src/cli.js upgrade apply /绝对路径/bim-content-agent-0.2.0.tar.gz --json
```

## API

- `GET /agent/app-manifest`
- `GET /agent/upgrade/status`
- `POST /agent/upgrade/check`
- `POST /agent/upgrade/apply`

升级完成后，主 Agent 仍应继续以 [docs/master-agent-operating-prompt.md](/Users/Weishengsu/dev/zhuoyusmart/bim-content-agent/docs/master-agent-operating-prompt.md) 为唯一操作协议。
