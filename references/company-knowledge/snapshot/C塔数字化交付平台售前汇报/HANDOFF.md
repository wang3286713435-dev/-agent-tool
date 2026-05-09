# C塔数字化交付平台售前汇报 - 交接说明

更新时间：2026-04-29

## 本轮用户需求

用户希望基于《数字化交付平台的核心逻辑.docx》制作一版面向客户介绍阶段的售前汇报 PPT，并围绕 C塔项目作为示范场景展开。视觉风格要求延续公司 C塔相关项目 PPT：蓝白为主、克制科技感、使用 C塔封面图和淡背景图。另需输出一份独立 Word 设计规范，方便后续制作公司 PPT 时快速对齐风格；同时输出本 Markdown 作为项目进度和上下文交接。

## 用户已明确确认

- 汇报场景：售前汇报，目前处于给客户介绍阶段。
- 页数：按建议制作 10-12 页，后续可按需添加。
- 产品能力状态：AI解析正在开发中；其他能力基本具备。
- C塔定位：数字化交付平台围绕 C塔交付，C塔既是视觉背景，也是示范场景。
- 设计规范：独立制作一份 Word 文档，作为后续公司 PPT 设计规范。
- 商业化：暂不涉及报价、价格包、版本定价。
- Logo：需要每页角落低透明 logo 或水印；最后一页做公司 PPT 名片。

## 当前输出文件

- PPTX：`/Users/Weishengsu/dev/zhuoyusmart/artifacts/digital-delivery-sales-c-tower/output/C塔数字化交付平台售前汇报.pptx`
- 补充机电交付页版本：`/Users/Weishengsu/dev/zhuoyusmart/artifacts/digital-delivery-sales-c-tower/output/C塔数字化交付平台售前汇报-补充机电交付版.pptx`
- Word 设计规范：`/Users/Weishengsu/dev/zhuoyusmart/artifacts/digital-delivery-sales-c-tower/output/卓羽智能PPT设计规范-蓝白科技风.docx`
- Word 设计规范高层汇报风格版：`/Users/Weishengsu/dev/zhuoyusmart/artifacts/digital-delivery-sales-c-tower/output/卓羽智能PPT设计规范-高层汇报风格版.docx`
- PPT 预览：`/Users/Weishengsu/dev/zhuoyusmart/artifacts/digital-delivery-sales-c-tower/previews/`
- PPT 缩略总览：`/Users/Weishengsu/dev/zhuoyusmart/artifacts/digital-delivery-sales-c-tower/previews/contact-sheet.jpg`
- 补充机电交付页版本预览：`/Users/Weishengsu/dev/zhuoyusmart/artifacts/digital-delivery-sales-c-tower/previews/with-mep-pages/`
- DOCX 结构预览 HTML：`/Users/Weishengsu/dev/zhuoyusmart/artifacts/digital-delivery-sales-c-tower/docx-previews/卓羽智能PPT设计规范-蓝白科技风.html`
- 生成脚本：`/Users/Weishengsu/dev/zhuoyusmart/artifacts/digital-delivery-sales-c-tower/src/build-sales-deck-and-doc.mjs`
- 补充页与高层风格设计规范脚本：`/Users/Weishengsu/dev/zhuoyusmart/artifacts/digital-delivery-sales-c-tower/src/add-mep-pages-and-update-style-doc.mjs`

## PPT 结构

1. 封面：C塔数字化交付平台
2. 售前判断：客户要的不是资料库，而是数字资产底座
3. C塔交付阶段的四类典型痛点
4. 总体逻辑：数据进 → 数据管 → 数据用 → 数据分发
5. 平台产品架构：一套入口，三类资产，四层能力
6. 场景一：数据采集与上传
7. 场景二：数据处理与治理
8. 场景三：数据应用与查询
9. 场景四：数据分发与共享
10. C塔示范落地路径：先小闭环，再全楼推广
11. 实施交付成果：不谈价格，先明确客户能拿到什么
12. 公司名片：卓羽智能

## 2026-04-29 补充内容

用户提供三张参考图片，并说明已经手动优化过售前汇报 PPT，该版本是公司高层喜欢的风格。要求基于最新版 PPT 保留主体内容、不修改原具体内容，仅根据设计规范调整视觉并把三张图片内容插入到 PPT 中，插入内容需可编辑可调整；图片无法处理时允许先留占位符。

本轮处理方式：

- 未覆盖用户修改后的原 PPT，另存为“补充机电交付版”。
- 在公司名片页前插入 3 页可编辑补充页，使公司名片仍保持最后一页。
- 第 12 页：数字化交付机电工程量化检测。
- 第 13 页：数字化交付信息完善。
- 第 14 页：数字化交付核心任务。
- 三页均使用 PPT 可编辑文本、表格、线条、占位图形重建参考图片内容。
- 参考图片中的设备照片、系统截图、模型界面未贴死低清截图，均以可编辑示意占位替代，后续如有高清素材可替换。
- 同步生成新版设计规范：`卓羽智能PPT设计规范-高层汇报风格版.docx`。

新增页预览位于：

- `previews/with-mep-pages/slide-12.png`
- `previews/with-mep-pages/slide-13.png`
- `previews/with-mep-pages/slide-14.png`
- `previews/with-mep-pages/contact-sheet.jpg`

## 核心表达口径

- 数字化交付平台不是普通资料库，而是把工程资料转化为可追溯、可查询、可运营的数字资产底座。
- C塔售前演示应优先讲“客户痛点 → 平台闭环 → C塔示范场景 → 实施路径 → 交付成果”。
- “数据进 → 数据管 → 数据用 → 数据分发”是主线。
- AI解析能力正在开发中，建议表达为下一阶段增强能力，避免写成已完成。
- 已具备/可交付能力可表达为：统一上传、OCR识别、标准化治理、BIM/SZ-IFC结构化、构件资料关联、权限留痕、API分发、交付包管理。

## 视觉系统

- 主色：深蓝 `#0B2F6B`，行动蓝 `#1267D8`，辅助青蓝 `#24A8D8`。
- 背景：封面使用 C塔清晰建筑图；内页使用 C塔淡背景图并叠加白色可读层。
- 页面气质：蓝白、清爽、工程科技感，避免霓虹/赛博/强光效。
- Logo 状态：本地未找到正式 logo 文件，当前使用文字型“卓羽智能 / ZHUOYU SMART”作为低透明角标水印。后续如提供正式 logo，可替换脚本中的 `addWatermark()`。
- 最后一页：当前做成公司名片，联系方式与二维码为可编辑占位。

## 验证情况

- PPTX 已通过脚本生成，并用 artifact-tool 从保存后的 PPTX 反向渲染 12 页 PNG。
- 已查看 contact-sheet 和重点页面，修复过第 4 页箭头文字贴边问题。
- DOCX 已生成，`unzip -t` 检查通过，`textutil` 可转换 HTML，正文结构共 60 段。
- DOCX 未完成 PNG 级视觉渲染：本机缺少 `soffice`，`render_docx.py` 无法运行；已检查 `/Applications/LibreOffice.app` 不存在，Homebrew 检查卡在 API 下载阶段后中止。
- 2026-04-29 补充版 PPTX 已通过 `unzip -t`，并从保存后的 PPTX 反向渲染出 15 页 PNG。
- 2026-04-29 高层风格版 DOCX 已通过 `unzip -t` 与 `textutil` HTML 转换检查；仍因本机缺少 `soffice` 未做 DOCX PNG 级视觉渲染。

## 后续优化建议

- 如果用户提供正式 logo、联系方式、二维码，应替换当前文字型水印和最后一页占位。
- 如果客户希望更偏产品售卖，可新增：产品功能清单、实施阶段计划、售后服务机制、版本能力边界。
- 如果客户进入商务阶段，可另起一版：标准版/专业版/企业版、实施周期、交付清单、报价逻辑。
- 如果需要真实演示感，可把第 8 页平台查询界面进一步细化为“可演示 UI 原型页”。
