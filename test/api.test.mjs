import test from "node:test";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createApp } from "../src/api.js";

async function withServer(fn, appOptions = {}) {
  const tmp = await mkdtemp(path.join(os.tmpdir(), "bim-agent-test-"));
  const knowledgeFile = path.join(tmp, "knowledge.md");
  await mkdir(path.join(tmp, "docs"), { recursive: true });
  await writeFile(knowledgeFile, "# 卓羽智能\nBIM、AIoT、数字化交付、数据治理、运营闭环。\n", "utf8");
  await writeFile(path.join(tmp, "docs", "master-agent-operating-prompt.md"), "# prompt\n", "utf8");
  await writeFile(path.join(tmp, "docs", "master-agent-article-module-handoff.md"), "# handoff\n", "utf8");
  await writeFile(path.join(tmp, "docs", "master-agent-api.md"), "# api\n", "utf8");
  await writeFile(path.join(tmp, "agent-app.manifest.json"), `${JSON.stringify({
    schema_version: 1,
    app_id: "com.zhuoyusmart.bim-content-agent",
    app_name: "BIM Content Agent",
    package_name: "bim-content-agent",
    release_version: "0.2.0-test",
    kind: "master-agent-module",
    integration_interface: {
      type: "markdown_prompt",
      path: "docs/master-agent-operating-prompt.md",
      handoff_path: "docs/master-agent-article-module-handoff.md",
      api_doc_path: "docs/master-agent-api.md"
    },
    runtime: {
      node: ">=20",
      default_port: 4017,
      start_command: "npm start",
      cli_command: "node src/cli.js"
    },
    knowledge: {
      embedded_paths: ["knowledge.md"],
      external_paths_allowed: false
    },
    mutable_paths: [".env", "data", "exports", "dist", ".upgrade"],
    packaging: {
      portable_bundle_root: "dist",
      include_paths: ["docs", "agent-app.manifest.json"]
    },
    self_upgrade: {
      supported: true,
      mode: "release_bundle_apply",
      backup_dir: ".upgrade/backups",
      staging_dir: ".upgrade/staging",
      preserve_paths: [".env", "data", "exports", ".upgrade"],
      upgradeable_paths: ["docs", "agent-app.manifest.json"],
      restart_required: true
    }
  }, null, 2)}\n`, "utf8");

  const config = {
    agent_name: "test-agent",
    timezone: "Asia/Shanghai",
    keywords: ["BIM 数字化交付"],
    exclude_keywords: [],
    knowledge_paths: [knowledgeFile],
    review_policy: { mode: "review_before_publish", require_master_agent_review: true },
    automation_policy: {
      auto_publish_enabled: false,
      low_risk_auto_tuning_enabled: true,
      high_risk_terms: ["政策", "标准", "承诺"]
    },
    llm: {
      provider: "openai_compatible",
      base_url: "https://api.openai.com/v1",
      api_key: null,
      model: "gpt-4.1-mini",
      fallback_model: "gpt-4.1-mini",
      timeout_ms: 30000,
      temperature: 0.3,
      prompt_version: "v1"
    },
    style_policy: {
      positioning: "建筑空间数字运营系统服务商",
      voice: "专业、克制、工程可信",
      business_terms: ["BIM", "AIoT", "数字化交付", "数据治理", "运营闭环"]
    },
    prompt_policy: {
      preferred_title_pattern: "一文读懂",
      target_reader: "客户",
      cta_style: "克制专业"
    },
    template_policy: {
      current_version: "branded_v1",
      fallback_version: "classic_v1",
      brand_accent: "#1d4ed8"
    },
    wechat_service_account: {
      mode: "mock",
      account_name: "卓羽智能服务号",
      author: "卓羽智能",
      default_thumb_media_id: "thumb_media_id_mock"
    },
    video_template: { render_video_file: false },
    seo_policy: { slug_prefix: "insights" },
    tuning_policy: { auto_apply_low_risk: true }
  };

  const app = await createApp({
    appRoot: tmp,
    stateFile: path.join(tmp, "state.json"),
    config,
    disableScheduler: true,
    ...appOptions
  });

  await new Promise((resolve) => app.server.listen(0, resolve));
  const port = app.server.address().port;
  const request = async (url, options = {}) => {
    const response = await fetch(`http://127.0.0.1:${port}${url}`, {
      ...options,
      headers: {
        "content-type": "application/json",
        ...(options.headers || {})
      }
    });
    const json = await response.json();
    return { response, json };
  };

  try {
    await fn({ request, tmp, port });
  } finally {
    app.scheduler.stop();
    await new Promise((resolve) => app.server.close(resolve));
    await rm(tmp, { recursive: true, force: true });
  }
}

test("agent exposes status and capabilities", async () => {
  await withServer(async ({ request }) => {
    const status = await request("/agent/status");
    assert.equal(status.response.status, 200);
    assert.equal(status.json.status, "ok");
    assert.equal(status.json.readiness.llm.ready, false);
    assert.match(status.json.readiness.llm.blockers[0], /LLM API Key/);
    assert.ok(["mock", "firecrawl"].includes(status.json.readiness.search.provider));
    if (!status.json.readiness.search.ready) {
      assert.match(status.json.readiness.search.blockers[0], /Firecrawl/);
    }
    assert.equal(status.json.readiness.wechat_history.ready, false);

    const capabilities = await request("/agent/capabilities");
    assert.equal(capabilities.response.status, 200);
    assert.equal(capabilities.json.supports.master_agent_review_requests, true);

    const manifest = await request("/agent/app-manifest");
    assert.equal(manifest.response.status, 200);
    assert.equal(manifest.json.manifest.app_id, "com.zhuoyusmart.bim-content-agent");

    const upgradeStatus = await request("/agent/upgrade/status");
    assert.equal(upgradeStatus.response.status, 200);
    assert.equal(upgradeStatus.json.upgrade_status.portable_ready, true);
  });
});

test("agent exposes llm health check even when remote model is not configured", async () => {
  await withServer(async ({ request }) => {
    const checked = await request("/agent/llm/check", {
      method: "POST",
      body: JSON.stringify({ prompt: "请简述 BIM 数字化交付。" })
    });
    assert.equal(checked.response.status, 200);
    assert.equal(checked.json.llm_check.configured, false);
    assert.equal(checked.json.llm_check.ok, false);
    assert.equal(checked.json.llm_check.trace.provider, "mock");
  });
});

test("agent config response redacts secrets", async () => {
  await withServer(async ({ request, tmp }) => {
    const updated = await request("/agent/config", {
      method: "POST",
      body: JSON.stringify({
        llm: {
          api_key: "primary-secret-key",
          fallback_api_key: "fallback-secret-key"
        },
        wechat_service_account: {
          app_secret: "wechat-secret"
        }
      })
    });

    assert.equal(updated.response.status, 200);
    assert.match(updated.json.config.llm.api_key, /^prim\.\.\..+/);
    assert.match(updated.json.config.llm.fallback_api_key, /^fall\.\.\..+/);
    assert.match(updated.json.config.wechat_service_account.app_secret, /^wech\.\.\..+/);

    const persistedState = JSON.parse(await readFile(path.join(tmp, "state.json"), "utf8"));
    assert.equal(persistedState.config.llm.api_key, null);
    assert.equal(persistedState.config.llm.fallback_api_key, null);
    assert.equal(persistedState.config.wechat_service_account.app_secret, null);
  });
});

test("agent exposes wechat publish connectivity check", async () => {
  const wechatPublishChecker = async () => ({
    ok: true,
    mode: "wechat_draft_api",
    access_token_ok: true,
    latency_ms: 123,
    checked_at: "2026-05-06T08:00:00.000Z",
    app_id_suffix: "ded5b6"
  });

  await withServer(async ({ request }) => {
    const checked = await request("/agent/wechat/check", {
      method: "POST",
      body: "{}"
    });
    assert.equal(checked.response.status, 200);
    assert.equal(checked.json.wechat_check.ok, true);
    assert.equal(checked.json.wechat_check.access_token_ok, true);
  }, { wechatPublishChecker });
});

test("search pipeline creates articles, insights, and topics", async () => {
  await withServer(async ({ request }) => {
    const search = await request("/runs/search", { method: "POST", body: "{}" });
    assert.equal(search.response.status, 200);
    assert.ok(search.json.articles.length >= 1);
    assert.ok(search.json.topics.length >= 1);
    assert.ok(search.json.style_profile.version);
    assert.ok(search.json.insights[0].llm_trace);

    const topics = await request("/topics");
    assert.equal(topics.response.status, 200);
    assert.ok(topics.json.topics[0].recommended_channels.includes("wechat_article"));
  });
});

test("draft review and publish package flow requires approval", async () => {
  await withServer(async ({ request }) => {
    await request("/runs/search", { method: "POST", body: "{}" });
    const generated = await request("/runs/generate-article", { method: "POST", body: "{}" });
    assert.equal(generated.response.status, 201);
    const draftId = generated.json.draft.id;
    const bodyLength = String(generated.json.draft.content.body || "")
      .replace(/```[\s\S]*?```/g, "")
      .replace(/[#>*`\-\n\r\s]/g, "")
      .length;
    assert.ok(bodyLength >= 1500, `expected article length >= 1500, got ${bodyLength}`);
    assert.ok(bodyLength <= 2000, `expected article length <= 2000, got ${bodyLength}`);

    const blockedPublish = await request(`/drafts/${draftId}/publish`, { method: "POST", body: "{}" });
    assert.equal(blockedPublish.response.status, 409);

    const review = await request(`/drafts/${draftId}/review-request`, { method: "POST", body: "{}" });
    assert.equal(review.response.status, 201);
    assert.equal(review.json.review_request.draft_id, draftId);

    const approved = await request(`/drafts/${draftId}/approve`, {
      method: "POST",
      body: JSON.stringify({ actor: "master_agent", comments: "内容可发布。" })
    });
    assert.equal(approved.response.status, 200);
    assert.equal(approved.json.draft.status, "approved");

    const blockedBeforeTemplate = await request(`/drafts/${draftId}/publish`, { method: "POST", body: "{}" });
    assert.equal(blockedBeforeTemplate.response.status, 409);

    const templated = await request(`/drafts/${draftId}/template`, { method: "POST", body: "{}" });
    assert.equal(templated.response.status, 201);
    assert.equal(templated.json.draft.status, "template_ready");
    assert.ok(templated.json.template.files.html.endsWith(".html"));
    assert.equal(templated.json.template.template_version, "branded_v1");

    const published = await request(`/drafts/${draftId}/publish`, { method: "POST", body: "{}" });
    assert.equal(published.response.status, 201);
    assert.equal(published.json.publish_job.status, "draft_created");
    assert.equal(published.json.draft.status, "publish_pending");
    assert.ok(published.json.publish_job.package_files.template_html.endsWith(".html"));
  });
});

test("master agent can revise drafts and control jobs", async () => {
  await withServer(async ({ request }) => {
    await request("/runs/search", { method: "POST", body: "{}" });
    const generated = await request("/runs/generate-seo-page", { method: "POST", body: "{}" });
    const draftId = generated.json.draft.id;

    const revised = await request(`/drafts/${draftId}/revise`, {
      method: "POST",
      body: JSON.stringify({ actor: "master_agent", instruction: "弱化趋势判断，增加客户场景。" })
    });
    assert.equal(revised.response.status, 200);
    assert.match(revised.json.draft.content.body, /内容修订说明/);

    const paused = await request("/jobs/job_daily_search/pause", { method: "POST", body: "{}" });
    assert.equal(paused.response.status, 200);
    assert.equal(paused.json.job.status, "paused");

    const resumed = await request("/jobs/job_daily_search/resume", { method: "POST", body: "{}" });
    assert.equal(resumed.response.status, 200);
    assert.equal(resumed.json.job.status, "active");
  });
});

test("wechat history import stores service account articles", async () => {
  const wechatHistoryImporter = async () => ({
    account: {
      nickname: "卓羽智能",
      username: "gh_test"
    },
    meta: {
      total_count: 1,
      publish_count: 0,
      masssend_count: 1,
      featured_count: 0,
      page_article_count: 1
    },
    summary: {
      imported_count: 1,
      hydrated_count: 1
    },
    articles: [
      {
        source: "wechat_service_account",
        account_nickname: "卓羽智能",
        account_username: "gh_test",
        history_id: "100000001:2247485001:1",
        msgid: 100000001,
        appmsgid: 2247485001,
        itemidx: 1,
        title: "测试服务号文章",
        url: "https://mp.weixin.qq.com/s/mock-article",
        digest: "这是一篇测试文章。",
        cover_url: "https://example.com/cover.jpg",
        read_num: 12,
        like_num: 0,
        share_num: 1,
        comment_num: 0,
        duration: 0,
        is_deleted: false,
        can_modify: true,
        published_at: "2026-05-01T06:00:00.000Z",
        fetched_at: "2026-05-06T06:00:00.000Z",
        content_html: "<p>正文</p>",
        content_text: "正文",
        content_word_count: 2,
        content_fetched_at: "2026-05-06T06:00:01.000Z",
        content_fetch_error: null
      }
    ]
  });

  await withServer(async ({ request }) => {
    const imported = await request("/runs/import-wechat-history", { method: "POST", body: "{}" });
    assert.equal(imported.response.status, 201);
    assert.equal(imported.json.summary.imported_count, 1);
    assert.equal(imported.json.wechat_articles[0].title, "测试服务号文章");
    assert.ok(imported.json.style_profile.version);

    const articles = await request("/wechat-articles?hydrated=true");
    assert.equal(articles.response.status, 200);
    assert.equal(articles.json.wechat_articles.length, 1);
    assert.equal(articles.json.wechat_articles[0].content_text, "正文");

    const status = await request("/agent/status");
    assert.equal(status.json.counts.wechat_articles, 1);
    assert.equal(status.json.counts.style_profiles, 1);
  }, { wechatHistoryImporter });
});

test("wechat thumb upload returns media_id and updates default thumb config", async () => {
  const wechatThumbUploader = async (_config, filePath) => ({
    file_path: filePath,
    media_id: "MEDIA_ID_TEST_001",
    url: "https://mmbiz.qpic.cn/mock-cover.jpg",
    type: "image"
  });

  await withServer(async ({ request }) => {
    const uploaded = await request("/wechat/upload-thumb", {
      method: "POST",
      body: JSON.stringify({
        file_path: "/tmp/cover.jpg"
      })
    });

    assert.equal(uploaded.response.status, 201);
    assert.equal(uploaded.json.thumb_upload.media_id, "MEDIA_ID_TEST_001");
    assert.equal(uploaded.json.thumb_upload.set_as_default, true);
    assert.equal(uploaded.json.thumb_upload.env_hint, "WECHAT_DEFAULT_THUMB_MEDIA_ID=MEDIA_ID_TEST_001");

    const updated = await request("/agent/config", {
      method: "POST",
      body: JSON.stringify({})
    });
    assert.equal(updated.json.config.wechat_service_account.default_thumb_media_id, "MEDIA_ID_TEST_001");
  }, { wechatThumbUploader });
});

test("wechat draft api falls back to manual package when credentials are missing", async () => {
  await withServer(async ({ request }) => {
    await request("/runs/search", { method: "POST", body: "{}" });
    const generated = await request("/runs/generate-article", { method: "POST", body: "{}" });
    const draftId = generated.json.draft.id;
    await request(`/drafts/${draftId}/approve`, {
      method: "POST",
      body: JSON.stringify({ actor: "master_agent", comments: "可以生成模板。" })
    });
    await request(`/drafts/${draftId}/template`, { method: "POST", body: "{}" });
    await request("/agent/config", {
      method: "POST",
      body: JSON.stringify({
        wechat_service_account: {
          mode: "wechat_draft_api",
          app_id: null,
          app_secret: null,
          default_thumb_media_id: null
        }
      })
    });

    const published = await request(`/drafts/${draftId}/publish`, { method: "POST", body: "{}" });
    assert.equal(published.response.status, 201);
    assert.equal(published.json.publish_job.status, "manual_package_created");
    assert.match(published.json.publish_job.note, /fallback/i);

    await request("/agent/config", {
      method: "POST",
      body: JSON.stringify({
        wechat_service_account: {
          mode: "mock"
        }
      })
    });

    const retried = await request(`/publish-jobs/${published.json.publish_job.id}/retry`, {
      method: "POST",
      body: "{}"
    });
    assert.equal(retried.response.status, 201);
    assert.equal(retried.json.publish_job.status, "draft_created");
    assert.equal(retried.json.publish_job.retry_of, published.json.publish_job.id);
    assert.equal(retried.json.draft.status, "publish_pending");

    const healing = await request("/healing-events");
    assert.equal(healing.response.status, 200);
    assert.equal(healing.json.healing_events[0].type, "publish_fallback_manual_package");
  });
});

test("tuning proposals can be listed and rolled back", async () => {
  const wechatHistoryImporter = async () => ({
    account: { nickname: "卓羽智能", username: "gh_test" },
    meta: { total_count: 1, publish_count: 0, masssend_count: 1, featured_count: 0, page_article_count: 1 },
    summary: { imported_count: 1, hydrated_count: 1 },
    articles: [
      {
        source: "wechat_service_account",
        account_nickname: "卓羽智能",
        account_username: "gh_test",
        history_id: "100000001:2247485001:1",
        msgid: 100000001,
        appmsgid: 2247485001,
        itemidx: 1,
        title: "从“顶层设计”到“项目实践”：一文详解新一代智能建造解决方案",
        url: "https://mp.weixin.qq.com/s/mock-article",
        digest: "这是一篇测试文章。",
        cover_url: "https://example.com/cover.jpg",
        read_num: 12,
        like_num: 0,
        share_num: 1,
        comment_num: 0,
        duration: 0,
        is_deleted: false,
        can_modify: true,
        published_at: "2026-05-01T06:00:00.000Z",
        fetched_at: "2026-05-06T06:00:00.000Z",
        content_html: "<p>正文</p>",
        content_text: "正文",
        content_word_count: 2,
        content_fetched_at: "2026-05-06T06:00:01.000Z",
        content_fetch_error: null
      }
    ]
  });

  await withServer(async ({ request }) => {
    await request("/runs/import-wechat-history", { method: "POST", body: "{}" });
    const listed = await request("/tuning/proposals");
    assert.equal(listed.response.status, 200);
    assert.ok(listed.json.tuning_proposals.length >= 1);

    const applied = listed.json.tuning_proposals.find((item) => item.status === "applied");
    assert.ok(applied);

    const rolledBack = await request(`/tuning/${applied.id}/rollback`, {
      method: "POST",
      body: JSON.stringify({ actor: "master_agent" })
    });
    assert.equal(rolledBack.response.status, 200);
    assert.equal(rolledBack.json.tuning_proposal.status, "rolled_back");
  }, { wechatHistoryImporter });
});
