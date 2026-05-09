import test from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import path from "node:path";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import { createApp } from "../src/api.js";

const execFileAsync = promisify(execFile);

async function withServer(fn, appOptions = {}) {
  const tmp = await mkdtemp(path.join(os.tmpdir(), "bim-agent-cli-test-"));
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
    agent_name: "cli-test-agent",
    timezone: "Asia/Shanghai",
    keywords: ["BIM 数字化交付"],
    exclude_keywords: [],
    knowledge_paths: [knowledgeFile],
    review_policy: { mode: "review_before_publish", require_master_agent_review: true },
    automation_policy: { auto_publish_enabled: false, low_risk_auto_tuning_enabled: true, high_risk_terms: ["政策"] },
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
    prompt_policy: { preferred_title_pattern: "一文读懂", target_reader: "客户", cta_style: "克制专业" },
    template_policy: { current_version: "branded_v1", fallback_version: "classic_v1", brand_accent: "#1d4ed8" },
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
  try {
    await fn({ tmp, port });
  } finally {
    app.scheduler.stop();
    await new Promise((resolve) => app.server.close(resolve));
    await rm(tmp, { recursive: true, force: true });
  }
}

test("cli status and search commands mirror API", async () => {
  await withServer(async ({ port }) => {
    const cliPath = path.join(process.cwd(), "src/cli.js");
    const env = { ...process.env, AGENT_BASE_URL: `http://127.0.0.1:${port}` };

    const status = await execFileAsync("node", [cliPath, "status", "--json"], {
      cwd: process.cwd(),
      env
    });
    const statusJson = JSON.parse(status.stdout);
    assert.equal(statusJson.status, "ok");

    const search = await execFileAsync("node", [cliPath, "search", "--json"], {
      cwd: process.cwd(),
      env
    });
    const searchJson = JSON.parse(search.stdout);
    assert.ok(searchJson.articles.length >= 1);

    const listTopics = await execFileAsync("node", [cliPath, "list", "topics", "--json"], {
      cwd: process.cwd(),
      env
    });
    const topicsJson = JSON.parse(listTopics.stdout);
    assert.ok(topicsJson.topics.length >= 1);

    const llmCheck = await execFileAsync("node", [cliPath, "llm", "check", "--json"], {
      cwd: process.cwd(),
      env
    });
    const llmCheckJson = JSON.parse(llmCheck.stdout);
    assert.equal(llmCheckJson.llm_check.trace.provider, "mock");

    const manifest = await execFileAsync("node", [cliPath, "app", "manifest", "--json"], {
      cwd: process.cwd(),
      env
    });
    const manifestJson = JSON.parse(manifest.stdout);
    assert.equal(manifestJson.manifest.app_id, "com.zhuoyusmart.bim-content-agent");
  });
});

test("cli wechat upload-thumb command mirrors API", async () => {
  const wechatThumbUploader = async (_config, filePath) => ({
    file_path: filePath,
    media_id: "MEDIA_ID_CLI_001",
    url: "https://mmbiz.qpic.cn/mock-cli-cover.jpg",
    type: "image"
  });

  await withServer(async ({ port }) => {
    const cliPath = path.join(process.cwd(), "src/cli.js");
    const env = { ...process.env, AGENT_BASE_URL: `http://127.0.0.1:${port}` };

    const uploaded = await execFileAsync("node", [cliPath, "wechat", "upload-thumb", "/tmp/cover.jpg", "--json"], {
      cwd: process.cwd(),
      env
    });
    const uploadedJson = JSON.parse(uploaded.stdout);
    assert.equal(uploadedJson.thumb_upload.media_id, "MEDIA_ID_CLI_001");
    assert.equal(uploadedJson.thumb_upload.set_as_default, true);
  }, { wechatThumbUploader });
});

test("cli wechat check command mirrors API", async () => {
  const wechatPublishChecker = async () => ({
    ok: true,
    mode: "wechat_draft_api",
    access_token_ok: true,
    latency_ms: 88,
    checked_at: "2026-05-06T08:00:00.000Z",
    app_id_suffix: "ded5b6"
  });

  await withServer(async ({ port }) => {
    const cliPath = path.join(process.cwd(), "src/cli.js");
    const env = { ...process.env, AGENT_BASE_URL: `http://127.0.0.1:${port}` };

    const checked = await execFileAsync("node", [cliPath, "wechat", "check", "--json"], {
      cwd: process.cwd(),
      env
    });
    const checkedJson = JSON.parse(checked.stdout);
    assert.equal(checkedJson.wechat_check.ok, true);
    assert.equal(checkedJson.wechat_check.access_token_ok, true);
  }, { wechatPublishChecker });
});
