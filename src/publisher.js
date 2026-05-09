import path from "node:path";
import { CONTENT_TYPES, DRAFT_STATUS } from "./constants.js";
import { makeId, nowIso, writeTextFile } from "./utils.js";
import { getWechatAccessToken } from "./wechat-media.js";

function renderPackageMarkdown(draft) {
  const cta = draft.content?.cta;
  const ctaSection = typeof cta === "object" && cta
    ? [
      "## 结语 CTA",
      cta.heading ? `标题：${cta.heading}` : null,
      cta.body || cta.text || "",
      cta.button_text ? `按钮文案：${cta.button_text}` : null,
      cta.button_hint ? `按钮说明：${cta.button_hint}` : null
    ].filter(Boolean)
    : [
      "## 结语 CTA",
      String(cta || "").trim()
    ].filter(Boolean);

  return [
    `# ${draft.content.title}`,
    "",
    `摘要：${draft.content.summary}`,
    "",
    `导语：${draft.content.lead}`,
    "",
    draft.content.body,
    "",
    "## 标签",
    (draft.content.tags || []).join(" / "),
    "",
    ...ctaSection,
    "",
    "## 来源",
    ...(draft.source_links || []).map((link) => `- ${link}`)
  ].join("\n");
}

async function submitWechatDraft(config, draftPayload) {
  if (!draftPayload?.articles?.[0]?.thumb_media_id) {
    const error = new Error("thumb_media_id is required for WeChat draft creation.");
    error.code = "WECHAT_THUMB_MEDIA_REQUIRED";
    throw error;
  }

  const accessToken = await getWechatAccessToken(config);
  const apiBase = String(config.wechat_service_account?.publish_api_base_url || "https://api.weixin.qq.com").replace(/\/$/, "");
  const url = `${apiBase}/cgi-bin/draft/add?access_token=${encodeURIComponent(accessToken)}`;
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "content-type": "application/json"
    },
    body: JSON.stringify(draftPayload)
  });
  const payload = await response.json();
  if (!response.ok || payload.errcode) {
    const error = new Error(`WeChat draft add failed: ${payload.errcode || response.status} ${payload.errmsg || ""}`.trim());
    error.code = "WECHAT_DRAFT_ADD_FAILED";
    throw error;
  }
  return payload.media_id;
}

async function createManualPackage(draft, { exportRoot, reason, payloadPath }) {
  const jobId = makeId("publish");
  const packageDir = path.join(exportRoot, "exports/publish-packages");
  const mdPath = path.join(packageDir, `${jobId}-${draft.content_type}.md`);
  const jsonPath = path.join(packageDir, `${jobId}-${draft.content_type}.json`);
  await writeTextFile(mdPath, renderPackageMarkdown(draft));
  await writeTextFile(jsonPath, JSON.stringify(draft, null, 2));

  return {
    id: jobId,
    draft_id: draft.id,
    content_type: draft.content_type,
    status: "manual_package_created",
    publish_mode: "manual_package",
    package_files: {
      markdown: mdPath,
      json: jsonPath,
      payload: payloadPath || null
    },
    note: reason,
    created_at: nowIso(),
    updated_at: nowIso()
  };
}

export async function createPublishJob(draft, { exportRoot, config, store }) {
  if (draft.content_type !== CONTENT_TYPES.WECHAT_ARTICLE) {
    if (draft.status !== DRAFT_STATUS.APPROVED && draft.status !== DRAFT_STATUS.TEMPLATE_READY) {
      const error = new Error("Draft must be approved before publish package creation.");
      error.statusCode = 409;
      throw error;
    }
    return createManualPackage(draft, { exportRoot, reason: "Only wechat_article is automated in v1." });
  }

  const retryableStatuses = new Set([
    DRAFT_STATUS.TEMPLATE_READY,
    DRAFT_STATUS.SCHEDULED,
    DRAFT_STATUS.FAILED
  ]);

  if (!retryableStatuses.has(draft.status) || !draft.template) {
    const error = new Error("WeChat article draft must generate a confirmed template before publishing.");
    error.statusCode = 409;
    throw error;
  }

  const mode = config.wechat_service_account?.mode || "manual_package";
  const jobId = makeId("publish");
  const packageDir = path.join(exportRoot, "exports/publish-packages");
  const publishPayloadPath = path.join(packageDir, `${jobId}-wechat_publish_payload.json`);
  const publishPayload = {
    job_id: jobId,
    draft_id: draft.id,
    template_id: draft.template.id,
    account_name: config.wechat_service_account?.account_name || "卓羽智能服务号",
    mode,
    title: draft.template.payload.title,
    digest: draft.template.payload.digest,
    wechat_draft_payload: draft.template.payload.wechat_draft_payload,
    template_files: draft.template.files,
    template_version: draft.template.template_version,
    created_at: nowIso()
  };

  await writeTextFile(publishPayloadPath, JSON.stringify(publishPayload, null, 2));

  if (mode === "mock_auto_publish" || mode === "mock") {
    return {
      id: jobId,
      draft_id: draft.id,
      content_type: draft.content_type,
      status: "draft_created",
      publish_mode: "mock",
      draft_media_id: `mock_draft_${jobId}`,
      package_files: {
        payload: publishPayloadPath,
        template_html: draft.template.files.html,
        template_markdown: draft.template.files.markdown,
        template_payload: draft.template.files.payload
      },
      created_at: nowIso(),
      updated_at: nowIso()
    };
  }

  if (mode === "wechat_draft_api") {
    try {
      const mediaId = await submitWechatDraft(config, draft.template.payload.wechat_draft_payload);
      return {
        id: jobId,
        draft_id: draft.id,
        content_type: draft.content_type,
        status: "draft_created",
        publish_mode: mode,
        draft_media_id: mediaId,
        package_files: {
          payload: publishPayloadPath,
          template_html: draft.template.files.html,
          template_markdown: draft.template.files.markdown,
          template_payload: draft.template.files.payload
        },
        created_at: nowIso(),
        updated_at: nowIso()
      };
    } catch (error) {
      await store?.logHealing?.("publish_fallback_manual_package", {
        draft_id: draft.id,
        mode,
        error: error.message
      });
      if (config.wechat_service_account?.allow_manual_fallback === false) {
        error.statusCode = 502;
        throw error;
      }
      return createManualPackage(draft, {
        exportRoot,
        payloadPath: publishPayloadPath,
        reason: `WeChat draft adapter failed, fallback to manual package: ${error.message}`
      });
    }
  }

  return createManualPackage(draft, {
    exportRoot,
    payloadPath: publishPayloadPath,
    reason: "WeChat draft adapter is not enabled; generated manual package instead."
  });
}
