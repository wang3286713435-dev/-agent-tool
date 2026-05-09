# Company Knowledge Snapshot

这个目录用于把卓羽智能的公司业务知识内收到 `bim-content-agent` 应用内部，便于：

- 跟随主 Agent 一起迁移
- 做可复现的文章风格训练
- 避免运行时依赖应用外部目录
- 为后续版本升级保留稳定知识输入

默认结构：

- `snapshot/`：从外部资料库同步进来的文本快照
- `snapshot-manifest.json`：最近一次同步记录

同步命令：

```bash
cd /Users/Weishengsu/dev/zhuoyusmart/bim-content-agent
npm run knowledge:sync
```

如需指定源目录：

```bash
node scripts/sync-company-knowledge.mjs --source /绝对路径/项目成果归档
```
