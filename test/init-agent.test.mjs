import test from "node:test";
import assert from "node:assert/strict";
import { summarizeEnvReadiness } from "../scripts/init-agent.mjs";

test("summarizeEnvReadiness detects missing core configuration", () => {
  const summary = summarizeEnvReadiness({});
  assert.equal(summary.llmConfigured, false);
  assert.equal(summary.wechatConfigured, false);
  assert.equal(summary.chromeConfigured, false);
  assert.ok(summary.blockers.some((item) => item.includes("LLM")));
  assert.ok(summary.blockers.some((item) => item.includes("WECHAT_APP_ID")));
});

test("summarizeEnvReadiness marks wechat ready when app, secret, and thumb/image config exist", () => {
  const summary = summarizeEnvReadiness({
    MINIMAX_API_KEY: "minimax-key",
    WECHAT_APP_ID: "wx-app",
    WECHAT_APP_SECRET: "wx-secret",
    WECHAT_DEFAULT_THUMB_MEDIA_ID: "media-id",
    CHROME_USER_DATA_DIR: "/Users/example/Library/Application Support/Google/Chrome",
    CHROME_PROFILE: "Default"
  });

  assert.equal(summary.llmConfigured, true);
  assert.equal(summary.wechatConfigured, true);
  assert.equal(summary.chromeConfigured, true);
  assert.equal(summary.blockers.length, 0);
});

test("summarizeEnvReadiness accepts MiniMax shared key for image generation", () => {
  const summary = summarizeEnvReadiness({
    MINIMAX_API_KEY: "minimax-key",
    IMAGE_GENERATION_PROVIDER: "minimax",
    WECHAT_APP_ID: "wx-app",
    WECHAT_APP_SECRET: "wx-secret"
  });

  assert.equal(summary.llmConfigured, true);
  assert.equal(summary.imageConfigured, true);
  assert.equal(summary.wechatConfigured, true);
  assert.equal(summary.blockers.includes("缺少封面配置（WECHAT_DEFAULT_THUMB_MEDIA_ID 或图像生成 Key）"), false);
});

test("summarizeEnvReadiness respects runtime config for image provider and thumb media", () => {
  const summary = summarizeEnvReadiness({
    MINIMAX_API_KEY: "minimax-key",
    WECHAT_APP_ID: "wx-app",
    WECHAT_APP_SECRET: "wx-secret"
  }, {
    image_generation: {
      provider: "minimax",
      api_key: "runtime-minimax-key"
    },
    wechat_service_account: {
      default_thumb_media_id: "runtime-thumb"
    }
  });

  assert.equal(summary.imageConfigured, true);
  assert.equal(summary.wechatConfigured, true);
  assert.equal(summary.blockers.length, 0);
});
