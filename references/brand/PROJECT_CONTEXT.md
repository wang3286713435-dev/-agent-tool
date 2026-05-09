# Zhuoyu Smart PPT Project Context

本项目从一个非项目会话迁移而来。新会话请先阅读本文件，再继续 PPT 优化工作。

## 项目目标

当前有两条工作线：

1. 已完成初稿：将 `数字化交付平台的核心逻辑.docx` 做成符合卓羽智能公司设计语言的 PPTX。
2. 待办：继续优化 `0-C塔建设整体方案-20260423-2.pptx`，重点重画 3-8 页架构图，并处理第 9 页告警数据流兼容/黑屏问题。

## 已对齐的设计语言

- 整体风格：白底、深蓝、蓝灰、克制科技感。
- 目标观感：专业、用心、像人类设计师做的企业汇报稿，不要一眼看出 AI 生成。
- 不要过度使用：霓虹、强光效、赛博、全息、炫技数字流。
- 图片定位：
  - 封面图可以较清晰，建立项目形象。
  - 内页背景图必须很淡，只提供氛围，不能抢架构内容。
- 架构图原则：
  - AI 图只做背景或中心视觉。
  - 文字、模块、连线、层级关系尽量用 PPT 可编辑元素重建。
  - 不允许改变原 PPT 内容和表达意思。

## 已完成交付：数字化交付平台 PPT

源文件：

- [数字化交付平台的核心逻辑.docx](/Users/Weishengsu/dev/zhuoyusmart/artifacts/digital-delivery-platform/source/数字化交付平台的核心逻辑.docx)

输出文件：

- [数字化交付平台核心逻辑.pptx](/Users/Weishengsu/dev/zhuoyusmart/artifacts/digital-delivery-platform/output/数字化交付平台核心逻辑.pptx)
- 完善版：[数字化交付平台核心逻辑-完善版.pptx](/Users/Weishengsu/dev/zhuoyusmart/artifacts/digital-delivery-platform/output/数字化交付平台核心逻辑-完善版.pptx)

预览：

- [contact-sheet.jpg](/Users/Weishengsu/dev/zhuoyusmart/artifacts/digital-delivery-platform/previews/contact-sheet.jpg)
- 单页预览位于 `/Users/Weishengsu/dev/zhuoyusmart/artifacts/digital-delivery-platform/previews/slide-01.png` 至 `slide-08.png`
- 完善版预览：[contact-sheet.jpg](/Users/Weishengsu/dev/zhuoyusmart/artifacts/digital-delivery-platform/previews/enriched/contact-sheet.jpg)
- 完善版单页预览位于 `/Users/Weishengsu/dev/zhuoyusmart/artifacts/digital-delivery-platform/previews/enriched/slide-01.png` 至 `slide-08.png`

生成源码：

- [deck.mjs](/Users/Weishengsu/dev/zhuoyusmart/artifacts/digital-delivery-platform/src/deck.mjs)
- [docx-extract.json](/Users/Weishengsu/dev/zhuoyusmart/artifacts/digital-delivery-platform/source/docx-extract.json)

已完成 PPT 结构：

1. 封面：数字化交付平台核心逻辑
2. 核心逻辑：数据进 → 数据管 → 数据用
3. 平台闭环：从工程资料到数字资产
4. 场景一：数据采集与上传
5. 场景二：数据处理与治理
6. 场景三：数据应用与查询
7. 场景四：数据分发与共享
8. 核心价值总结

已验证：

- 已从保存后的 PPTX 反向渲染 8 页 PNG 做视觉检查。
- 图片已正确嵌入 PPTX，不依赖本地下载路径。
- 当前未发现明显文字遮挡或图片缺失。

## C塔方案待优化

原始 PPT：

- [0-C塔建设整体方案-20260423-2.pptx](/Users/Weishengsu/dev/zhuoyusmart/artifacts/c-tower/original/0-C塔建设整体方案-20260423-2.pptx)

已确认视觉素材：

- 封面图：[c-tower-cover.png](/Users/Weishengsu/dev/zhuoyusmart/artifacts/c-tower/assets/c-tower-cover.png)
- 3-8 页内页淡背景图：[c-tower-interior-bg.png](/Users/Weishengsu/dev/zhuoyusmart/artifacts/c-tower/assets/c-tower-interior-bg.png)

原始预览：

- [原始预览 contact-sheet.jpg](/Users/Weishengsu/dev/zhuoyusmart/artifacts/c-tower/previews/original/contact-sheet.jpg)
- 单页预览位于 `/Users/Weishengsu/dev/zhuoyusmart/artifacts/c-tower/previews/original/slide-01.png` 至 `slide-13.png`

已观察到的问题：

- 第 3-8 页是技术方案架构页，内容完整但信息密度高，偏“清单堆料”。
- 第 4、5 页组件数量尤其多，现场汇报时第一眼阅读压力较大。
- 第 9 页在渲染预览中几乎黑屏，仅少量文字可见，需确认原 PPT 是否正常显示；若不正常，建议按原逻辑重画为“感知设备 → AI 大脑 → 联动对象 → 联动指令”的数据流图。
- 第 10-12 页图片风格不统一，建议做成统一的场景能力展示页。

建议优化方向：

- 第 3 页「建设蓝图」：重画成总览架构，保留“驾驶舱/智慧管理系统/经营服务系统/重点智慧场景/平台能力/边缘接入/安全审计”等原意。
- 第 4 页「总体功能架构」：按“用户入口 → 业务应用 → 平台能力 → 物联接入 → 边缘设备”重构，左右保留运营管理与安全防护。
- 第 5 页「总体技术架构」：按“现场设备、边缘层、IaaS、TPaaS、BPaaS、业务应用层”重构云边协同技术栈。
- 第 6 页「总体数据架构」：按“数据源 → 数据集成 → 数据仓库/湖 → 数据治理 → 数据服务 → 数据应用”做数据流表达。
- 第 7 页「算法训练工具架构」：改为 MLOps 流水线，“数据管理 → 开发训练 → 模型管理 → 模型部署 → 在线推理 → 监控运维”。
- 第 8 页「安全防护管理」：改为纵深防御体系，“终端安全、边缘安全、云平台安全、应用安全、数据安全、安全审计/等保合规”。

详细待办见：

- [TODO.md](/Users/Weishengsu/dev/zhuoyusmart/TODO.md)

## 用户明确要求

- PPT 中的内容和想表达的意思不允许更改。
- 如果发现明显错别字或语病，应先标出并询问，不要擅自改变含义。
- 重点是视觉重构、层级梳理、排版优化。
- 架构模块名称、层级关系、业务逻辑尽量保留原意。

## 新会话接续建议

新会话开场可以直接说：

```text
请先阅读 /Users/Weishengsu/dev/zhuoyusmart/PROJECT_CONTEXT.md，然后继续优化 C塔建设整体方案 PPT。注意不改变原 PPT 内容和表达意思。
```
