import http from "node:http";
import path from "node:path";
import { APP_ROOT, loadDefaultConfig, resolveKnowledgePaths, sanitizeConfigForOutput } from "./config.js";
import { JsonStore } from "./store.js";
import { DRAFT_STATUS, REVIEW_DECISIONS } from "./constants.js";
import { mergeDeep, readJsonRequest, sendHtml, sendJson } from "./utils.js";
import { refreshStyleProfile, runArticleGeneration, runSearchPipeline, runSeoGeneration, runVideoGeneration } from "./pipeline.js";
import { createReviewDecision, createReviewRequest, statusAfterDecision } from "./review.js";
import { reviseDraftContent } from "./content.js";
import { createPublishJob } from "./publisher.js";
import { generateWechatArticleTemplate } from "./template.js";
import { startScheduler } from "./scheduler.js";
import { importWechatHistory } from "./wechat-history.js";
import { checkWechatPublishConnection, uploadWechatThumbImage } from "./wechat-media.js";
import { generateWechatCoverImage } from "./cover-image.js";
import { loadKnowledgeProfile } from "./knowledge.js";
import { applyStrategyTuningProposal, rollbackStrategyTuningProposal } from "./tuning.js";
import { createLlmRuntime } from "./llm.js";
import { buildAgentAppManifestView, buildAgentUpgradeStatus, loadAgentAppManifest } from "./app-manifest.js";
import { applyAgentUpgrade, inspectAgentUpgradePackage, readLastUpgradeReport } from "./upgrade.js";

function dashboardHtml() {
  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>BIM内容增长 Agent</title>
  <style>
    body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Noto Sans SC", sans-serif; color: #0b1220; background: #f6f9fc; }
    main { max-width: 980px; margin: 0 auto; padding: 48px 24px; }
    h1 { margin: 0 0 8px; color: #0f1f35; }
    p { color: #334155; line-height: 1.75; }
    code { background: #eaf2ff; padding: 2px 6px; border-radius: 6px; }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 16px; margin-top: 24px; }
    section { background: #fff; border: 1px solid #dbe5f1; border-radius: 8px; padding: 18px; box-shadow: 0 18px 42px rgba(15, 23, 42, 0.055); }
    li { margin: 8px 0; color: #334155; }
  </style>
</head>
<body>
  <main>
    <h1>BIM内容增长 Agent</h1>
    <p>服务已启动。当前以 API + CLI 形式运行，主路径：历史文章导入 / 资讯采集 → LLM 生成文案 → 主 Agent 审核 → 微信模板生成 → 自动写入草稿箱。</p>
    <div class="grid">
      <section>
        <h2>CLI</h2>
        <ul>
          <li><code>agent status</code></li>
          <li><code>agent search</code></li>
          <li><code>agent generate-article</code></li>
          <li><code>agent llm check</code></li>
        </ul>
      </section>
      <section>
        <h2>运行</h2>
        <ul>
          <li><code>POST /runs/search</code></li>
          <li><code>POST /runs/import-wechat-history</code></li>
          <li><code>POST /runs/generate-article</code></li>
          <li><code>POST /wechat/upload-thumb</code></li>
          <li><code>GET /sources</code></li>
          <li><code>GET /insights</code></li>
          <li><code>GET /wechat-articles</code></li>
          <li><code>GET /publish-jobs</code></li>
        </ul>
      </section>
      <section>
        <h2>审核</h2>
        <ul>
          <li><code>GET /topics</code></li>
          <li><code>GET /drafts</code></li>
          <li><code>POST /drafts/{id}/review-request</code></li>
          <li><code>POST /drafts/{id}/approve</code></li>
          <li><code>POST /drafts/{id}/template</code></li>
          <li><code>POST /drafts/{id}/publish</code></li>
          <li><code>GET /tuning/proposals</code></li>
        </ul>
      </section>
    </div>
  </main>
</body>
</html>`;
}

async function capabilities(appRoot) {
  const manifest = await loadAgentAppManifest(appRoot);
  return {
    agent: "bim-content-growth-agent",
    version: manifest.release_version,
    primary_content_types: ["wechat_article"],
    deferred_content_types: ["channels_video", "seo_page"],
    supports: {
      cli_management: true,
      scheduled_search: true,
      company_knowledge_from_local_files: true,
      firecrawl_search_when_configured: true,
      wechat_history_import_from_local_chrome: true,
      openai_compatible_llm: true,
      llm_health_check: true,
      wechat_thumb_upload: true,
      portable_agent_packaging: true,
      manifest_endpoint: true,
      self_upgrade_release_apply: true,
      style_profile_generation: true,
      source_and_insight_review: true,
      review_before_publish: true,
      master_agent_review_requests: true,
      wechat_article_template_generation: true,
      wechat_publish_adapter: true,
      wechat_draft_api_adapter: true,
      manual_publish_packages: true,
      runtime_self_healing: true,
      strategy_tuning: true,
      video_review_file_generation: false,
      direct_channels_publish: false,
      direct_website_publish: false
    },
    automation_route: ["v1 collect and write copy", "v2 human-confirmed template generation", "v3 adapter-backed draft box publishing"]
  };
}

function matchDraftAction(pathname) {
  const match = pathname.match(/^\/drafts\/([^/]+)(?:\/([^/]+))?$/);
  if (!match) return null;
  return { id: decodeURIComponent(match[1]), action: match[2] || null };
}

function matchJobAction(pathname) {
  const match = pathname.match(/^\/jobs\/([^/]+)\/(pause|resume)$/);
  if (!match) return null;
  return { id: decodeURIComponent(match[1]), action: match[2] };
}

function matchPublishJobAction(pathname) {
  const match = pathname.match(/^\/publish-jobs\/([^/]+)\/(retry)$/);
  if (!match) return null;
  return { id: decodeURIComponent(match[1]), action: match[2] };
}

function matchTuningAction(pathname) {
  const match = pathname.match(/^\/tuning\/([^/]+)\/(apply|rollback)$/);
  if (!match) return null;
  return { id: decodeURIComponent(match[1]), action: match[2] };
}

async function ensureTopicExists(store, appRoot) {
  if (store.getState().topics.length === 0) {
    await runSearchPipeline(store, appRoot);
  }
}

function closeOpenReviewRequests(store, draftId, decision) {
  for (const request of store.getState().reviewRequests) {
    if (request.draft_id === draftId && request.status === "open") {
      request.status = "closed";
      request.decision = decision;
      request.updated_at = new Date().toISOString();
    }
  }
}

function nextDraftStatusForPublishJob(job) {
  if (job.status === "draft_created") return DRAFT_STATUS.PUBLISH_PENDING;
  if (job.status === "manual_package_created") return DRAFT_STATUS.SCHEDULED;
  if (job.status === "auto_published") return DRAFT_STATUS.PUBLISHED;
  return DRAFT_STATUS.FAILED;
}

function buildReadiness(config, state) {
  const imageProvider = config.image_generation?.provider || "openai";
  const reusableMiniMaxImageKey = imageProvider === "minimax"
    && /minimax|minimaxi/i.test(String(config.llm?.base_url || ""))
    && config.llm?.api_key;
  const effectiveImageApiKey = config.image_generation?.api_key || reusableMiniMaxImageKey || null;
  const llmBlockers = [];
  if (!config.llm?.api_key) llmBlockers.push("缺少 LLM API Key");
  if (!config.llm?.base_url) llmBlockers.push("缺少 LLM Base URL");
  if (!config.llm?.model) llmBlockers.push("缺少 LLM Model");

  const searchBlockers = [];
  if (!process.env.FIRECRAWL_API_KEY) {
    searchBlockers.push("未配置 Firecrawl API Key，当前会回退到 mock 搜索源");
  }

  const wechatDraftBlockers = [];
  const imageGenerationReady = Boolean(
    config.image_generation?.enabled
    && config.image_generation?.auto_generate_wechat_cover
    && effectiveImageApiKey
    && config.image_generation?.base_url
    && config.image_generation?.model
  );
  const imageGenerationBlockers = [];
  if (config.image_generation?.enabled) {
    if (!effectiveImageApiKey) {
      imageGenerationBlockers.push(imageProvider === "minimax" ? "缺少 MINIMAX_IMAGE_API_KEY 或 MINIMAX_API_KEY" : "缺少 OPENAI_IMAGE_API_KEY");
    }
    if (!config.image_generation?.base_url) imageGenerationBlockers.push("缺少 OPENAI_IMAGE_BASE_URL");
    if (!config.image_generation?.model) imageGenerationBlockers.push("缺少 OPENAI_IMAGE_MODEL");
  }

  if (config.wechat_service_account?.mode === "wechat_draft_api") {
    if (!config.wechat_service_account?.app_id) wechatDraftBlockers.push("缺少 WECHAT_APP_ID");
    if (!config.wechat_service_account?.app_secret) wechatDraftBlockers.push("缺少 WECHAT_APP_SECRET");
    if (!config.wechat_service_account?.default_thumb_media_id && !imageGenerationReady) {
      wechatDraftBlockers.push("缺少 WECHAT_DEFAULT_THUMB_MEDIA_ID");
    }
  }

  const historyBlockers = [];
  if (state.wechatArticles.length === 0) {
    historyBlockers.push("尚未导入服务号历史文章");
  }

  return {
    llm: {
      ready: llmBlockers.length === 0,
      blockers: llmBlockers
    },
    search: {
      ready: searchBlockers.length === 0,
      provider: process.env.FIRECRAWL_API_KEY ? "firecrawl" : "mock",
      blockers: searchBlockers
    },
    wechat_history: {
      ready: historyBlockers.length === 0,
      blockers: historyBlockers
    },
    wechat_publish: {
      mode: config.wechat_service_account?.mode || "manual_package",
      ready: wechatDraftBlockers.length === 0,
      blockers: wechatDraftBlockers
    },
    image_generation: {
      ready: !config.image_generation?.enabled || imageGenerationBlockers.length === 0,
      blockers: imageGenerationBlockers
    },
    production_ready: llmBlockers.length === 0
      && searchBlockers.length === 0
      && historyBlockers.length === 0
      && wechatDraftBlockers.length === 0
  };
}

export async function createApp(options = {}) {
  const appRoot = options.appRoot || APP_ROOT;
  const config = options.config || await loadDefaultConfig(options.configFile);
  const store = new JsonStore({
    stateFile: options.stateFile || path.join(appRoot, "data/state.json"),
    initialConfig: config
  });
  await store.load();

  const scheduler = options.disableScheduler
    ? { stop() {} }
    : startScheduler({
      store,
      appRoot,
      runSearchPipeline,
      runArticleGeneration,
      runVideoGeneration,
      runSeoGeneration
    });
  const wechatHistoryImporter = options.wechatHistoryImporter || importWechatHistory;
  const wechatThumbUploader = options.wechatThumbUploader || uploadWechatThumbImage;
  const wechatPublishChecker = options.wechatPublishChecker || checkWechatPublishConnection;
  const coverImageGenerator = options.coverImageGenerator || generateWechatCoverImage;

  async function handler(req, res) {
    const url = new URL(req.url, "http://localhost");
    const pathname = url.pathname;
    const method = req.method.toUpperCase();

    try {
      if (method === "GET" && pathname === "/") {
        return sendHtml(res, dashboardHtml());
      }

      if (method === "GET" && pathname === "/agent/status") {
        const state = store.getState();
        const readiness = buildReadiness(state.config, state);
        return sendJson(res, 200, {
          status: "ok",
          agent_name: state.config.agent_name,
          review_mode: state.config.review_policy?.mode,
          search_provider: process.env.FIRECRAWL_API_KEY ? "firecrawl" : "mock",
          readiness,
          counts: {
            source_articles: state.sourceArticles.length,
            wechat_articles: state.wechatArticles.length,
            style_profiles: state.styleProfiles.length,
            insights: state.insights.length,
            topics: state.topics.length,
            drafts: state.drafts.length,
            review_requests: state.reviewRequests.length,
            publish_jobs: state.publishJobs.length,
            healing_events: state.healingEvents.length,
            tuning_proposals: state.strategyTuningProposals.length
          },
          llm: {
            provider: state.config.llm?.provider || "openai_compatible",
            base_url: state.config.llm?.base_url || null,
            model: state.config.llm?.model || null,
            fallback_model: state.config.llm?.fallback_model || null,
            fallback_base_url: state.config.llm?.fallback_base_url || null,
            prompt_version: state.config.llm?.prompt_version || null,
            configured: Boolean(state.config.llm?.api_key)
          },
          latest_style_profile_version: state.styleProfiles[0]?.version || null,
          app_version: (await loadAgentAppManifest(appRoot)).release_version,
          jobs: state.jobs,
          recent_runs: state.agentRunLogs.slice(0, 8),
          recent_audits: state.auditLogs.slice(0, 8),
          recent_healing_events: state.healingEvents.slice(0, 8)
        });
      }

      if (method === "GET" && pathname === "/agent/capabilities") {
        return sendJson(res, 200, await capabilities(appRoot));
      }

      if (method === "GET" && pathname === "/agent/app-manifest") {
        const manifest = await buildAgentAppManifestView({
          appRoot,
          config: store.getConfig()
        });
        return sendJson(res, 200, { manifest });
      }

      if (method === "GET" && pathname === "/agent/upgrade/status") {
        const upgradeStatus = await buildAgentUpgradeStatus({
          appRoot,
          config: store.getConfig()
        });
        return sendJson(res, 200, {
          upgrade_status: {
            ...upgradeStatus,
            last_upgrade: await readLastUpgradeReport(appRoot)
          }
        });
      }

      if (method === "POST" && pathname === "/agent/llm/check") {
        const body = await readJsonRequest(req);
        const llmRuntime = createLlmRuntime(store.getConfig());
        const result = await llmRuntime.checkConnection(body.prompt);
        return sendJson(res, 200, { llm_check: result });
      }

      if (method === "POST" && pathname === "/agent/wechat/check") {
        try {
          const result = await wechatPublishChecker(store.getConfig());
          return sendJson(res, 200, { wechat_check: result });
        } catch (error) {
          return sendJson(res, error.statusCode || 502, {
            wechat_check: {
              ok: false,
              mode: store.getConfig().wechat_service_account?.mode || "manual_package",
              access_token_ok: false,
              error: error.message,
              code: error.code || "WECHAT_CHECK_FAILED",
              checked_at: new Date().toISOString()
            }
          });
        }
      }

      if (method === "POST" && pathname === "/agent/config") {
        const body = await readJsonRequest(req);
        const updated = mergeDeep(store.getConfig(), body);
        await store.updateConfig(updated);
        return sendJson(res, 200, { config: sanitizeConfigForOutput(updated) });
      }

      if (method === "POST" && pathname === "/agent/upgrade/check") {
        const body = await readJsonRequest(req);
        const packageInfo = await inspectAgentUpgradePackage(body.package_path, { appRoot });
        return sendJson(res, 200, {
          upgrade_package: {
            package_path: packageInfo.package_path,
            bundle_root: packageInfo.bundle_root,
            compatible: packageInfo.compatible,
            restart_required: packageInfo.restart_required,
            current_version: packageInfo.current_manifest.release_version,
            candidate_version: packageInfo.candidate_manifest.release_version,
            integration_interface: packageInfo.candidate_manifest.integration_interface
          }
        });
      }

      if (method === "POST" && pathname === "/agent/upgrade/apply") {
        const body = await readJsonRequest(req);
        const report = await applyAgentUpgrade(body.package_path, {
          appRoot,
          actor: body.actor || "master_agent"
        });
        await store.audit("agent_upgrade_applied", report, body.actor || "master_agent");
        return sendJson(res, 200, { upgrade_applied: report });
      }

      if (method === "POST" && pathname === "/runs/search") {
        const result = await runSearchPipeline(store, appRoot);
        return sendJson(res, 200, result);
      }

      if (method === "POST" && pathname === "/runs/import-wechat-history") {
        const body = await readJsonRequest(req);
        const result = await wechatHistoryImporter(body);
        const records = result.articles.map((article) => ({
          ...article,
          imported_at: new Date().toISOString()
        }));
        await store.upsertMany("wechatArticles", records, (item) => item.url);
        const knowledge = await loadKnowledgeProfile(store.getConfig(), resolveKnowledgePaths(store.getConfig(), appRoot));
        const styleProfile = await refreshStyleProfile(store, store.getConfig(), knowledge);
        await store.audit("wechat_history_imported", {
          imported_count: records.length,
          hydrated_count: result.summary?.hydrated_count || 0,
          account_nickname: result.account?.nickname || null
        }, "project_agent");
        await store.logRun("import_wechat_history", "success", {
          imported_count: records.length,
          hydrated_count: result.summary?.hydrated_count || 0,
          style_profile_version: styleProfile.version
        });
        return sendJson(res, 201, {
          ...result,
          wechat_articles: records,
          style_profile: styleProfile
        });
      }

      if (method === "POST" && pathname === "/wechat/upload-thumb") {
        const body = await readJsonRequest(req);
        const uploaded = await wechatThumbUploader(store.getConfig(), body.file_path);

        if (body.set_as_default !== false) {
          const updatedConfig = mergeDeep(store.getConfig(), {
            wechat_service_account: {
              default_thumb_media_id: uploaded.media_id
            }
          });
          await store.updateConfig(updatedConfig);
        }

        await store.audit("wechat_thumb_uploaded", {
          file_path: uploaded.file_path,
          media_id: uploaded.media_id,
          set_as_default: body.set_as_default !== false
        }, body.actor || "project_agent");

        return sendJson(res, 201, {
          thumb_upload: {
            ...uploaded,
            set_as_default: body.set_as_default !== false,
            env_hint: `WECHAT_DEFAULT_THUMB_MEDIA_ID=${uploaded.media_id}`
          }
        });
      }

      if (method === "POST" && pathname === "/runs/generate-article") {
        await ensureTopicExists(store, appRoot);
        const body = await readJsonRequest(req);
        const draft = await runArticleGeneration(store, appRoot, body);
        return sendJson(res, 201, { draft });
      }

      if (method === "POST" && pathname === "/runs/generate-video") {
        await ensureTopicExists(store, appRoot);
        const body = await readJsonRequest(req);
        const draft = await runVideoGeneration(store, appRoot, body);
        return sendJson(res, 201, { draft });
      }

      if (method === "POST" && pathname === "/runs/generate-seo-page") {
        await ensureTopicExists(store, appRoot);
        const body = await readJsonRequest(req);
        const draft = await runSeoGeneration(store, appRoot, body);
        return sendJson(res, 201, { draft });
      }

      if (method === "GET" && pathname === "/topics") {
        return sendJson(res, 200, { topics: store.getState().topics });
      }

      if (method === "GET" && pathname === "/sources") {
        return sendJson(res, 200, { sources: store.getState().sourceArticles });
      }

      if (method === "GET" && pathname === "/wechat-articles") {
        const hydratedOnly = url.searchParams.get("hydrated") === "true";
        const limitValue = Number(url.searchParams.get("limit") || 0);
        let articles = store.getState().wechatArticles;
        if (hydratedOnly) articles = articles.filter((item) => item.content_text);
        if (Number.isFinite(limitValue) && limitValue > 0) {
          articles = articles.slice(0, limitValue);
        }
        return sendJson(res, 200, { wechat_articles: articles });
      }

      if (method === "GET" && pathname === "/insights") {
        return sendJson(res, 200, { insights: store.getState().insights });
      }

      if (method === "GET" && pathname === "/style-profile") {
        return sendJson(res, 200, { style_profile: store.getState().styleProfiles[0] || null });
      }

      if (method === "GET" && pathname === "/drafts") {
        const type = url.searchParams.get("type");
        const status = url.searchParams.get("status");
        let drafts = store.getState().drafts;
        if (type) drafts = drafts.filter((draft) => draft.content_type === type);
        if (status) drafts = drafts.filter((draft) => draft.status === status);
        return sendJson(res, 200, { drafts });
      }

      if (method === "GET" && pathname === "/review-requests") {
        const status = url.searchParams.get("status");
        let reviewRequests = store.getState().reviewRequests;
        if (status) reviewRequests = reviewRequests.filter((request) => request.status === status);
        return sendJson(res, 200, { review_requests: reviewRequests });
      }

      if (method === "GET" && pathname === "/publish-jobs") {
        return sendJson(res, 200, { publish_jobs: store.getState().publishJobs });
      }

      if (method === "GET" && pathname === "/healing-events") {
        return sendJson(res, 200, { healing_events: store.getState().healingEvents.slice(0, 200) });
      }

      if (method === "GET" && pathname === "/tuning/proposals") {
        return sendJson(res, 200, { tuning_proposals: store.getState().strategyTuningProposals });
      }

      if (method === "GET" && pathname === "/audit-logs") {
        return sendJson(res, 200, { audit_logs: store.getState().auditLogs.slice(0, 200) });
      }

      const draftRoute = matchDraftAction(pathname);
      if (draftRoute) {
        const draft = store.findById("drafts", draftRoute.id);
        if (!draft) return sendJson(res, 404, { error: "Draft not found." });

        if (method === "PATCH" && !draftRoute.action) {
          const body = await readJsonRequest(req);
          const updated = await store.updateById("drafts", draft.id, body);
          await store.audit("draft_patched_by_master_agent", { draft_id: draft.id, patch_keys: Object.keys(body) }, body.actor || "master_agent");
          return sendJson(res, 200, { draft: updated });
        }

        if (method === "POST" && draftRoute.action === "review-request") {
          const request = createReviewRequest(draft);
          store.getState().reviewRequests.unshift(request);
          await store.updateById("drafts", draft.id, { status: DRAFT_STATUS.REVIEWING });
          await store.audit("review_request_created", { draft_id: draft.id, review_request_id: request.id });
          await store.save();
          return sendJson(res, 201, { review_request: request });
        }

        if (method === "POST" && draftRoute.action === "approve") {
          const body = await readJsonRequest(req);
          const decision = createReviewDecision(draft, { ...body, decision: REVIEW_DECISIONS.APPROVE });
          store.getState().reviewDecisions.unshift(decision);
          closeOpenReviewRequests(store, draft.id, decision.decision);
          const updated = await store.updateById("drafts", draft.id, { status: DRAFT_STATUS.APPROVED });
          await store.audit("draft_approved", { draft_id: draft.id, decision_id: decision.id }, body.actor || "master_agent");
          await store.save();
          return sendJson(res, 200, { draft: updated, review_decision: decision });
        }

        if (method === "POST" && draftRoute.action === "template") {
          const styleProfile = store.getState().styleProfiles[0] || null;
          const template = await generateWechatArticleTemplate(draft, {
            exportRoot: appRoot,
            config: store.getConfig(),
            styleProfile,
            store,
            coverImageGenerator,
            wechatThumbUploader
          });
          const updated = await store.updateById("drafts", draft.id, {
            status: DRAFT_STATUS.TEMPLATE_READY,
            template
          });
          await store.audit("wechat_template_generated", { draft_id: draft.id, template_id: template.id }, "project_agent");
          await store.save();
          return sendJson(res, 201, { draft: updated, template });
        }

        if (method === "POST" && draftRoute.action === "reject") {
          const body = await readJsonRequest(req);
          const decision = createReviewDecision(draft, { ...body, decision: REVIEW_DECISIONS.REJECT });
          store.getState().reviewDecisions.unshift(decision);
          closeOpenReviewRequests(store, draft.id, decision.decision);
          const updated = await store.updateById("drafts", draft.id, { status: DRAFT_STATUS.REJECTED });
          await store.audit("draft_rejected", { draft_id: draft.id, decision_id: decision.id }, body.actor || "master_agent");
          await store.save();
          return sendJson(res, 200, { draft: updated, review_decision: decision });
        }

        if (method === "POST" && draftRoute.action === "revise") {
          const body = await readJsonRequest(req);
          const revised = reviseDraftContent(draft, body.instruction || body.comments);
          const updated = await store.updateById("drafts", draft.id, revised);
          await store.audit("draft_revised", { draft_id: draft.id, instruction: body.instruction || body.comments }, body.actor || "master_agent");
          return sendJson(res, 200, { draft: updated });
        }

        if (method === "POST" && draftRoute.action === "publish") {
          const job = await createPublishJob(draft, {
            exportRoot: appRoot,
            config: store.getConfig(),
            store
          });
          store.getState().publishJobs.unshift(job);
          const updatedDraft = await store.updateById("drafts", draft.id, {
            status: nextDraftStatusForPublishJob(job)
          });
          await store.audit("publish_job_created", { draft_id: draft.id, publish_job_id: job.id, status: job.status }, "project_agent");
          await store.save();
          return sendJson(res, 201, { draft: updatedDraft, publish_job: job });
        }

        if (method === "POST" && draftRoute.action === "review-decision") {
          const body = await readJsonRequest(req);
          const decision = createReviewDecision(draft, body);
          store.getState().reviewDecisions.unshift(decision);
          closeOpenReviewRequests(store, draft.id, decision.decision);
          const updated = await store.updateById("drafts", draft.id, { status: statusAfterDecision(decision.decision) });
          await store.audit("review_decision_received", { draft_id: draft.id, decision_id: decision.id }, body.actor || "master_agent");
          await store.save();
          return sendJson(res, 200, { draft: updated, review_decision: decision });
        }
      }

      const jobRoute = matchJobAction(pathname);
      if (jobRoute && method === "POST") {
        const job = store.getState().jobs.find((item) => item.id === jobRoute.id)
          || store.getState().publishJobs.find((item) => item.id === jobRoute.id);
        if (!job) return sendJson(res, 404, { error: "Job not found." });
        job.status = jobRoute.action === "pause" ? "paused" : "active";
        job.updated_at = new Date().toISOString();
        await store.audit(`job_${jobRoute.action}`, { job_id: job.id }, "master_agent");
        await store.save();
        return sendJson(res, 200, { job });
      }

      const publishJobRoute = matchPublishJobAction(pathname);
      if (publishJobRoute && method === "POST") {
        const previousJob = store.findById("publishJobs", publishJobRoute.id);
        if (!previousJob) return sendJson(res, 404, { error: "Publish job not found." });
        const draft = store.findById("drafts", previousJob.draft_id);
        if (!draft) return sendJson(res, 404, { error: "Draft not found for publish retry." });
        const retried = await createPublishJob(draft, {
          exportRoot: appRoot,
          config: store.getConfig(),
          store
        });
        retried.retry_of = previousJob.id;
        previousJob.updated_at = new Date().toISOString();
        store.getState().publishJobs.unshift(retried);
        const updatedDraft = await store.updateById("drafts", draft.id, {
          status: nextDraftStatusForPublishJob(retried)
        });
        await store.audit("publish_job_retried", { from_job_id: previousJob.id, to_job_id: retried.id, draft_id: draft.id }, "project_agent");
        await store.save();
        return sendJson(res, 201, { draft: updatedDraft, publish_job: retried });
      }

      const tuningRoute = matchTuningAction(pathname);
      if (tuningRoute && method === "POST") {
        const actor = (await readJsonRequest(req)).actor || "master_agent";
        const proposal = tuningRoute.action === "apply"
          ? await applyStrategyTuningProposal(store, tuningRoute.id, actor)
          : await rollbackStrategyTuningProposal(store, tuningRoute.id, actor);
        return sendJson(res, 200, { tuning_proposal: proposal, config: store.getConfig() });
      }

      return sendJson(res, 404, { error: "Not found." });
    } catch (error) {
      const statusCode = error.statusCode || 500;
      return sendJson(res, statusCode, {
        error: error.publicMessage || error.message,
        statusCode
      });
    }
  }

  const server = http.createServer(handler);
  return {
    server,
    store,
    scheduler,
    close: () => {
      scheduler.stop();
      server.close();
    }
  };
}

export async function listen(options = {}) {
  const app = await createApp(options);
  const port = options.port || Number(process.env.AGENT_PORT || 4017);
  await new Promise((resolve) => app.server.listen(port, resolve));
  return { ...app, port };
}
