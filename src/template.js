import path from "node:path";
import { CONTENT_TYPES, DRAFT_STATUS, TEMPLATE_VERSIONS } from "./constants.js";
import { hashText, makeId, nowIso, sentenceLimit, writeTextFile } from "./utils.js";

function escapeHtml(input) {
  return String(input || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function normalizeCtaContent(rawCta) {
  const fallbackBody = "欢迎关注卓羽智能，了解BIM数字化交付与智慧建筑运营解决方案。";
  if (!rawCta) {
    return {
      heading: "结语",
      body: fallbackBody,
      button_text: "",
      button_hint: ""
    };
  }

  if (typeof rawCta === "string") {
    return {
      heading: "结语",
      body: rawCta.trim() || fallbackBody,
      button_text: "",
      button_hint: ""
    };
  }

  if (Array.isArray(rawCta)) {
    return {
      heading: "结语",
      body: rawCta.map((item) => String(item || "").trim()).filter(Boolean).join(" "),
      button_text: "",
      button_hint: ""
    };
  }

  if (typeof rawCta === "object") {
    const heading = String(rawCta.heading || rawCta.title || "结语").trim() || "结语";
    const body = [
      rawCta.body,
      rawCta.text,
      rawCta.summary,
      rawCta.copy
    ]
      .map((item) => String(item || "").trim())
      .filter(Boolean)[0] || fallbackBody;

    return {
      heading,
      body,
      button_text: String(rawCta.button_text || rawCta.buttonText || "").trim(),
      button_hint: String(rawCta.button_hint || rawCta.buttonHint || "").trim()
    };
  }

  return {
    heading: "结语",
    body: fallbackBody,
    button_text: "",
    button_hint: ""
  };
}

function renderCtaBlock(rawCta, accent) {
  const cta = normalizeCtaContent(rawCta);
  const button = cta.button_text
    ? `<div style="margin-top:12px;"><span style="display:inline-flex;align-items:center;min-height:40px;padding:0 16px;border-radius:999px;background:${accent};color:#ffffff;font-size:14px;font-weight:700;">${escapeHtml(cta.button_text)}</span></div>`
    : "";
  const hint = cta.button_hint
    ? `<div style="margin-top:10px;font-size:13px;line-height:1.8;color:#475569;">${escapeHtml(cta.button_hint)}</div>`
    : "";

  return [
    `<section style="margin:22px 0 0;padding:18px;border-radius:14px;background:#eff6ff;border:1px solid #dbeafe;">`,
    `<div style="font-size:14px;color:${accent};font-weight:700;margin-bottom:8px;">${escapeHtml(cta.heading)}</div>`,
    `<div style="font-size:15px;line-height:1.9;color:#1e293b;">${escapeHtml(cta.body)}</div>`,
    button,
    hint,
    `</section>`
  ].join("");
}

function renderCtaMarkdown(rawCta) {
  const cta = normalizeCtaContent(rawCta);
  return [
    "## 结语 CTA",
    cta.heading !== "结语" ? `标题：${cta.heading}` : null,
    cta.body,
    cta.button_text ? `按钮文案：${cta.button_text}` : null,
    cta.button_hint ? `按钮说明：${cta.button_hint}` : null
  ].filter(Boolean).join("\n");
}

function ctaToPlainText(rawCta) {
  const cta = normalizeCtaContent(rawCta);
  return [
    cta.heading !== "结语" ? cta.heading : null,
    cta.body,
    cta.button_text ? `按钮文案：${cta.button_text}` : null,
    cta.button_hint ? `按钮说明：${cta.button_hint}` : null
  ].filter(Boolean).join("\n");
}

function parseMarkdownBlocks(markdown) {
  const lines = String(markdown || "").split(/\r?\n/);
  const blocks = [];
  let paragraphLines = [];
  let listItems = [];
  let quoteLines = [];

  function flushParagraph() {
    if (paragraphLines.length > 0) {
      blocks.push({ type: "p", text: paragraphLines.join("\n").trim() });
      paragraphLines = [];
    }
  }

  function flushList() {
    if (listItems.length > 0) {
      blocks.push({ type: "list", items: listItems });
      listItems = [];
    }
  }

  function flushQuote() {
    if (quoteLines.length > 0) {
      blocks.push({ type: "quote", text: quoteLines.join("\n").trim() });
      quoteLines = [];
    }
  }

  function flushAll() {
    flushParagraph();
    flushList();
    flushQuote();
  }

  for (const rawLine of lines) {
    const line = rawLine.trimEnd();
    const trimmed = line.trim();

    if (!trimmed) {
      flushAll();
      continue;
    }

    if (trimmed.startsWith("## ")) {
      flushAll();
      blocks.push({ type: "h2", text: trimmed.slice(3).trim() });
      continue;
    }

    if (trimmed.startsWith("- ")) {
      flushParagraph();
      flushQuote();
      listItems.push(trimmed.replace(/^- /, "").trim());
      continue;
    }

    if (trimmed.startsWith("> ")) {
      flushParagraph();
      flushList();
      quoteLines.push(trimmed.slice(2).trim());
      continue;
    }

    flushList();
    flushQuote();
    paragraphLines.push(trimmed);
  }

  flushAll();
  return blocks;
}

function renderWechatContentFragment(content, config, styleProfile) {
  const accent = styleProfile?.template_guidance?.accent_color || config.template_policy?.brand_accent || "#1d4ed8";
  const tags = Array.isArray(content.tags) ? content.tags.filter(Boolean) : [];
  const blocks = parseMarkdownBlocks(content.body);
  const renderedBody = blocks.map((block) => {
    if (block.type === "h2") {
      return `<h2 style="margin:34px 0 12px;font-size:21px;line-height:1.42;color:#0f172a;border-left:4px solid ${accent};padding-left:12px;font-weight:800;letter-spacing:0;">${escapeHtml(block.text)}</h2>`;
    }
    if (block.type === "quote") {
      return `<section style="margin:22px 0;padding:16px 18px;border-radius:14px;background:#eff6ff;border:1px solid #dbeafe;color:#1e3a8a;font-size:15px;line-height:1.9;box-shadow:inset 0 0 0 1px rgba(255,255,255,0.35);">${escapeHtml(block.text)}</section>`;
    }
    if (block.type === "list") {
      const items = block.items.map((item) => `<li style="margin:8px 0;">${escapeHtml(item)}</li>`).join("");
      return `<ul style="padding-left:20px;margin:16px 0;color:#334155;font-size:16px;line-height:1.85;">${items}</ul>`;
    }
    return `<p style="margin:16px 0;color:#334155;font-size:16px;line-height:1.95;">${escapeHtml(block.text).replace(/\n/g, "<br />")}</p>`;
  }).join("\n");

  const tagHtml = tags.length
    ? `<section style="display:flex;flex-wrap:wrap;gap:8px;margin:18px 0 0;">${tags.map((item) => `<span style="display:inline-flex;align-items:center;height:28px;padding:0 12px;border-radius:999px;background:rgba(255,255,255,0.12);border:1px solid rgba(255,255,255,0.16);color:#dbeafe;font-size:12px;font-weight:600;">${escapeHtml(item)}</span>`).join("")}</section>`
    : "";
  const leadBlock = content.lead
    ? `<section style="margin:20px 0 4px;padding:18px 20px;border-radius:16px;background:#ffffff;border:1px solid #dbeafe;box-shadow:0 12px 30px rgba(37,99,235,0.08);"><div style="font-size:13px;color:${accent};font-weight:700;margin-bottom:8px;">导语</div><div style="font-size:16px;line-height:1.92;color:#1e293b;">${escapeHtml(content.lead)}</div></section>`
    : "";
  const sourceInsight = content.source_digest?.[0];
  const sourceInsightBlock = sourceInsight
    ? `<section style="margin:0 0 18px;padding:16px 18px;border-radius:16px;background:#f8fbff;border:1px solid #dbeafe;"><div style="font-size:13px;color:${accent};font-weight:700;margin-bottom:6px;">行业判断</div><div style="font-size:15px;line-height:1.9;color:#1e293b;">${escapeHtml(sourceInsight.trend_summary || "")}</div></section>`
    : "";
  const sourceLinks = (content.source_links || [])
    .map((link) => `<li style="margin:8px 0;"><a href="${escapeHtml(link)}" style="color:${accent};text-decoration:none;word-break:break-all;">${escapeHtml(link)}</a></li>`)
    .join("");
  const imageSuggestions = (content.inline_image_suggestions || [])
    .map((item) => `<li style="margin:8px 0;">${escapeHtml(item)}</li>`)
    .join("");

  return [
    `<section style="font-family:-apple-system,BlinkMacSystemFont,'PingFang SC','Noto Sans SC',sans-serif;color:#0f172a;">`,
    `<section style="padding:24px 22px 18px;background:linear-gradient(135deg,#07111f 0%,#0f1f35 62%,#1d4ed8 100%);">`,
    `<div style="display:inline-flex;align-items:center;min-height:28px;padding:0 12px;border-radius:999px;background:rgba(219,234,254,0.12);border:1px solid rgba(219,234,254,0.2);color:#dbeafe;font-size:12px;font-weight:700;">卓羽智能 BIM 内容解读</div>`,
    `<h1 style="margin:18px 0 12px;font-size:29px;line-height:1.34;color:#ffffff;font-weight:800;letter-spacing:0;">${escapeHtml(content.title)}</h1>`,
    `<p style="margin:0;color:#cbd5e1;font-size:13px;line-height:1.7;">${escapeHtml(config.wechat_service_account?.account_name || "卓羽智能服务号")} · ${escapeHtml(config.wechat_service_account?.author || "卓羽智能")} · 建筑空间数字运营系统服务商</p>`,
    tagHtml,
    `</section>`,
    `<section style="padding:0 22px 20px;background:#ffffff;">`,
    `<section style="margin:-18px 0 0;padding:18px 20px;border-radius:18px;background:linear-gradient(180deg,#eff6ff 0%,#f8fbff 100%);border:1px solid #dbeafe;box-shadow:0 14px 36px rgba(15,23,42,0.08);">`,
    `<div style="font-size:13px;color:${accent};font-weight:800;margin-bottom:8px;">核心摘要</div>`,
    `<div style="font-size:16px;line-height:1.95;color:#1e293b;">${escapeHtml(content.summary || "")}</div>`,
    `</section>`,
    leadBlock,
    sourceInsightBlock,
    `<section style="margin:0 0 18px;padding:16px 18px;border-radius:16px;background:#0f172a;color:#f8fafc;box-shadow:0 16px 36px rgba(15,23,42,0.12);">`,
    `<div style="font-size:13px;color:#93c5fd;font-weight:700;margin-bottom:6px;">业务结合</div>`,
    `<div style="font-size:15px;line-height:1.95;">${escapeHtml(content.source_digest?.[0]?.company_relevance || "围绕卓羽智能的 BIM、AIoT、数字化交付与运营闭环能力展开解读。")}</div>`,
    `</section>`,
    renderedBody,
    `<section style="margin:30px 0 0;padding:16px 18px;border-radius:16px;border:1px dashed #cbd5e1;background:#f8fafc;">`,
    `<div style="font-size:13px;color:${accent};font-weight:700;margin-bottom:6px;">配图建议</div>`,
    `<ul style="padding-left:20px;margin:0;color:#475569;font-size:15px;line-height:1.8;">${imageSuggestions}</ul>`,
    `</section>`,
    `<section style="margin:18px 0 0;padding:16px 18px;border-radius:16px;background:#f8fafc;border:1px solid #e2e8f0;">`,
    `<div style="font-size:13px;color:${accent};font-weight:700;margin-bottom:6px;">参考来源</div>`,
    `<ul style="padding-left:20px;margin:0;color:#334155;font-size:14px;line-height:1.8;">${sourceLinks}</ul>`,
    `</section>`,
    renderCtaBlock(content.cta, accent),
    `<section style="margin:18px 0 0;padding:14px 18px;border-top:1px solid #e2e8f0;color:#64748b;font-size:12px;line-height:1.8;">内容由卓羽智能 BIM 内容项目 Agent 生成并经主 Agent 审核，模板遵循公司蓝白科技风与工程可信表达规范。</section>`,
    `</section>`,
    `</section>`
  ].join("");
}

function renderClassicFragment(content, config) {
  const blocks = parseMarkdownBlocks(content.body);
  const renderedBody = blocks.map((block) => {
    if (block.type === "h2") return `<h2>${escapeHtml(block.text)}</h2>`;
    if (block.type === "quote") return `<blockquote>${escapeHtml(block.text)}</blockquote>`;
    return `<p>${escapeHtml(block.text || block.items?.join(" / ") || "").replace(/\n/g, "<br />")}</p>`;
  }).join("\n");
  return [
    `<article>`,
    `<h1>${escapeHtml(content.title)}</h1>`,
    `<p><strong>${escapeHtml(config.wechat_service_account?.account_name || "卓羽智能服务号")}</strong></p>`,
    `<p>${escapeHtml(content.summary || "")}</p>`,
    renderedBody,
    `<p>${escapeHtml(ctaToPlainText(content.cta))}</p>`,
    `</article>`
  ].join("");
}

function wrapPreview(fragment, content) {
  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(content.title)}</title>
  <style>
    body { margin: 0; background: #eef4fb; padding: 24px 12px 48px; }
    main { max-width: 760px; margin: 0 auto; background: #ffffff; box-shadow: 0 20px 60px rgba(15, 23, 42, 0.08); border-radius: 16px; overflow: hidden; }
  </style>
</head>
<body>
  <main>${fragment}</main>
</body>
</html>`;
}

function renderWechatMarkdown(draft) {
  const content = draft.content;
  return [
    `# ${content.title}`,
    "",
    `摘要：${content.summary}`,
    "",
    `导语：${content.lead}`,
    "",
    content.body,
    "",
    "## 封面图建议",
    content.cover_image_prompt,
    "",
    "## 正文配图建议",
    ...(content.inline_image_suggestions || []).map((item) => `- ${item}`),
    "",
    renderCtaMarkdown(content.cta),
    "",
    "## 标签",
    (content.tags || []).join(" / "),
    "",
    "## 参考来源",
    ...(draft.source_links || []).map((link) => `- ${link}`)
  ].join("\n");
}

function buildDraftPayload(draft, config, fragmentHtml, thumbMediaId) {
  return {
    articles: [
      {
        title: draft.content.title,
        author: config.wechat_service_account?.author || "卓羽智能",
        digest: sentenceLimit(draft.content.summary, 120),
        content: fragmentHtml,
        content_source_url: draft.source_links?.[0] || "",
        thumb_media_id: thumbMediaId || config.wechat_service_account?.default_thumb_media_id || null,
        need_open_comment: 0,
        only_fans_can_comment: 0
      }
    ]
  };
}

function renderTemplateByVersion(version, draft, config, styleProfile) {
  if (version === TEMPLATE_VERSIONS.CLASSIC_V1) {
    const fragment = renderClassicFragment(draft.content, config);
    return {
      template_version: TEMPLATE_VERSIONS.CLASSIC_V1,
      fragment_html: fragment,
      preview_html: wrapPreview(fragment, draft.content)
    };
  }

  const fragment = renderWechatContentFragment(draft.content, config, styleProfile);
  return {
    template_version: TEMPLATE_VERSIONS.BRANDED_V1,
    fragment_html: fragment,
    preview_html: wrapPreview(fragment, draft.content)
  };
}

async function ensureThumbMediaAsset(draft, { exportRoot, config, styleProfile, store, coverImageGenerator, wechatThumbUploader }) {
  if (config.wechat_service_account?.default_thumb_media_id) {
    return {
      source: "config_default",
      media_id: config.wechat_service_account.default_thumb_media_id,
      file_path: null,
      url: null,
      generated: false
    };
  }

  if (!config.image_generation?.enabled || !config.image_generation?.auto_generate_wechat_cover) {
    return null;
  }
  if (!coverImageGenerator || !wechatThumbUploader) {
    return null;
  }

  try {
    const cover = await coverImageGenerator(draft, {
      config,
      exportRoot,
      styleProfile
    });
    const uploaded = await wechatThumbUploader(config, cover.file_path);
    await store?.audit?.("wechat_cover_generated", {
      draft_id: draft.id,
      cover_file_path: cover.file_path,
      media_id: uploaded.media_id,
      provider: cover.provider,
      model: cover.model
    }, "project_agent");
    return {
      source: "generated",
      generated: true,
      media_id: uploaded.media_id,
      url: uploaded.url || null,
      file_path: cover.file_path,
      prompt_path: cover.prompt_path,
      prompt: cover.prompt,
      provider: cover.provider,
      model: cover.model,
      size: cover.size,
      quality: cover.quality,
      latency_ms: cover.latency_ms
    };
  } catch (error) {
    await store?.logHealing?.("wechat_cover_generation_failed", {
      draft_id: draft.id,
      error: error.message
    });
    return null;
  }
}

export async function generateWechatArticleTemplate(draft, {
  exportRoot,
  config,
  styleProfile,
  store,
  coverImageGenerator,
  wechatThumbUploader
}) {
  if (draft.content_type !== CONTENT_TYPES.WECHAT_ARTICLE) {
    const error = new Error("Only wechat_article drafts can generate WeChat article templates.");
    error.statusCode = 409;
    throw error;
  }
  if (draft.status !== DRAFT_STATUS.APPROVED && draft.status !== DRAFT_STATUS.TEMPLATE_READY) {
    const error = new Error("Draft must be approved before template generation.");
    error.statusCode = 409;
    throw error;
  }

  const templateId = makeId("template");
  const outputDir = path.join(exportRoot, "exports/wechat-templates");
  const htmlPath = path.join(outputDir, `${templateId}.html`);
  const markdownPath = path.join(outputDir, `${templateId}.md`);
  const payloadPath = path.join(outputDir, `${templateId}.json`);

  let rendered;
  try {
    rendered = renderTemplateByVersion(
      config.template_policy?.current_version || TEMPLATE_VERSIONS.BRANDED_V1,
      draft,
      config,
      styleProfile
    );
  } catch (error) {
    await store?.logHealing?.("template_render_fallback", {
      draft_id: draft.id,
      from_version: config.template_policy?.current_version || TEMPLATE_VERSIONS.BRANDED_V1,
      to_version: config.template_policy?.fallback_version || TEMPLATE_VERSIONS.CLASSIC_V1,
      error: error.message
    });
    rendered = renderTemplateByVersion(
      config.template_policy?.fallback_version || TEMPLATE_VERSIONS.CLASSIC_V1,
      draft,
      config,
      styleProfile
    );
  }

  const markdown = renderWechatMarkdown(draft);
  const coverAsset = await ensureThumbMediaAsset(draft, {
    exportRoot,
    config,
    styleProfile,
    store,
    coverImageGenerator,
    wechatThumbUploader
  });
  const thumbMediaId = coverAsset?.media_id || config.wechat_service_account?.default_thumb_media_id || null;
  const wechatDraftPayload = buildDraftPayload(draft, config, rendered.fragment_html, thumbMediaId);
  const renderChecksum = hashText(`${rendered.preview_html}\n${markdown}\n${JSON.stringify(wechatDraftPayload)}`);

  const payload = {
    template_id: templateId,
    content_type: CONTENT_TYPES.WECHAT_ARTICLE,
    draft_id: draft.id,
    title: draft.content.title,
    author: config.wechat_service_account?.author || "卓羽智能",
    digest: sentenceLimit(draft.content.summary, 120),
    content_html: rendered.preview_html,
    wechat_article_html: rendered.fragment_html,
    content_markdown: markdown,
    wechat_draft_payload: wechatDraftPayload,
    content_source_url: draft.source_links?.[0] || "",
    cover_image_prompt: draft.content.cover_image_prompt,
    thumb_media_id: thumbMediaId,
    cover_asset: coverAsset,
    need_open_comment: false,
    only_fans_can_comment: false,
    tags: draft.content.tags || [],
    source_links: draft.source_links || [],
    template_version: rendered.template_version,
    style_profile_version: draft.style_profile_version || styleProfile?.version || null,
    render_checksum: renderChecksum,
    created_at: nowIso()
  };

  await writeTextFile(htmlPath, rendered.preview_html);
  await writeTextFile(markdownPath, markdown);
  await writeTextFile(payloadPath, JSON.stringify(payload, null, 2));

  return {
    id: templateId,
    draft_id: draft.id,
    content_type: CONTENT_TYPES.WECHAT_ARTICLE,
    status: "template_ready",
    files: {
      html: htmlPath,
      markdown: markdownPath,
      payload: payloadPath
    },
    payload,
    template_version: rendered.template_version,
    render_checksum: renderChecksum,
    created_at: nowIso(),
    updated_at: nowIso()
  };
}
