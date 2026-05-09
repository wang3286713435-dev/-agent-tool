import test from "node:test";
import assert from "node:assert/strict";
import { applyEnvironmentConfig } from "../src/config.js";

function withEnv(patch, fn) {
  const previous = {};
  for (const key of Object.keys(patch)) {
    previous[key] = process.env[key];
    if (patch[key] === null) {
      delete process.env[key];
    } else {
      process.env[key] = patch[key];
    }
  }

  try {
    return fn();
  } finally {
    for (const key of Object.keys(patch)) {
      if (previous[key] === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = previous[key];
      }
    }
  }
}

test("applyEnvironmentConfig supports MiniMax primary with DeepSeek fallback", () => {
  withEnv({
    MINIMAX_API_KEY: "minimax-key",
    MINIMAX_BASE_URL: "https://api.minimax.io/v1",
    MINIMAX_MODEL: "MiniMax-M2.5-highspeed",
    OPENAI_API_KEY: "deepseek-key",
    OPENAI_BASE_URL: "https://api.deepseek.com/v1",
    LLM_MODEL: "deepseek-v4-flash",
    LLM_FALLBACK_MODEL: null,
    LLM_API_KEY: null,
    LLM_BASE_URL: null,
    LLM_FALLBACK_API_KEY: null,
    LLM_FALLBACK_BASE_URL: null,
    DEEPSEEK_API_KEY: null,
    DEEPSEEK_BASE_URL: null,
    DEEPSEEK_MODEL: null
  }, () => {
    const config = applyEnvironmentConfig({
      llm: {
        base_url: "https://api.openai.com/v1",
        api_key: null,
        model: "gpt-5.4-mini",
        fallback_model: "gpt-4.1-mini"
      }
    });

    assert.equal(config.llm.api_key, "minimax-key");
    assert.equal(config.llm.base_url, "https://api.minimax.io/v1");
    assert.equal(config.llm.model, "MiniMax-M2.5-highspeed");
    assert.equal(config.llm.fallback_api_key, "deepseek-key");
    assert.equal(config.llm.fallback_base_url, "https://api.deepseek.com/v1");
    assert.equal(config.llm.fallback_model, "deepseek-v4-flash");
  });
});

test("applyEnvironmentConfig supports MiniMax image generation with shared key", () => {
  withEnv({
    IMAGE_GENERATION_PROVIDER: "minimax",
    IMAGE_GENERATION_ENABLED: "true",
    MINIMAX_API_KEY: "minimax-key",
    MINIMAX_IMAGE_API_KEY: null,
    MINIMAX_IMAGE_BASE_URL: "https://api.minimax.io/v1",
    MINIMAX_IMAGE_MODEL: "image-01",
    IMAGE_GENERATION_ASPECT_RATIO: "16:9",
    IMAGE_GENERATION_RESPONSE_FORMAT: "base64"
  }, () => {
    const config = applyEnvironmentConfig({
      llm: {
        base_url: "https://api.minimax.io/v1",
        api_key: null,
        model: "MiniMax-M2.7-highspeed"
      },
      image_generation: {
        provider: "openai",
        enabled: true,
        base_url: "https://api.openai.com/v1",
        model: "gpt-image-2"
      }
    });

    assert.equal(config.image_generation.provider, "minimax");
    assert.equal(config.image_generation.api_key, "minimax-key");
    assert.equal(config.image_generation.base_url, "https://api.minimax.io/v1");
    assert.equal(config.image_generation.model, "image-01");
    assert.equal(config.image_generation.aspect_ratio, "16:9");
    assert.equal(config.image_generation.response_format, "base64");
  });
});
