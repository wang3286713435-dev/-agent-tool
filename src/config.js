import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadEnvironmentFiles } from "./env.js";
import { maskSecret, mergeDeep } from "./utils.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const APP_ROOT = path.resolve(__dirname, "..");
export const WORKSPACE_ROOT = path.resolve(APP_ROOT, "..");

loadEnvironmentFiles([
  path.join(APP_ROOT, ".env.local"),
  path.join(APP_ROOT, ".env"),
  path.join(WORKSPACE_ROOT, ".env.local"),
  path.join(WORKSPACE_ROOT, ".env")
]);

export async function loadDefaultConfig(configFile = path.join(APP_ROOT, "config/default-config.json")) {
  const raw = await readFile(configFile, "utf8");
  const config = JSON.parse(raw);
  return applyEnvironmentConfig(config);
}

function buildPrimaryLlmConfig(config) {
  if (process.env.MINIMAX_API_KEY) {
    return {
      api_key: process.env.MINIMAX_API_KEY,
      base_url: process.env.MINIMAX_BASE_URL || "https://api.minimax.io/v1",
      model: process.env.MINIMAX_MODEL || "MiniMax-M2.5-highspeed"
    };
  }

  return {
    api_key: process.env.LLM_API_KEY || process.env.OPENAI_API_KEY || config.llm?.api_key || null,
    base_url: process.env.LLM_BASE_URL || process.env.OPENAI_BASE_URL || config.llm?.base_url,
    model: process.env.LLM_MODEL || config.llm?.model
  };
}

function buildFallbackLlmConfig(config) {
  const explicitFallbackEndpoint = {
    api_key: process.env.LLM_FALLBACK_API_KEY || process.env.DEEPSEEK_API_KEY || config.llm?.fallback_api_key || null,
    base_url: process.env.LLM_FALLBACK_BASE_URL || process.env.DEEPSEEK_BASE_URL || config.llm?.fallback_base_url || null
  };

  const explicitFallbackModel = process.env.LLM_FALLBACK_MODEL || process.env.DEEPSEEK_MODEL || null;

  if (explicitFallbackEndpoint.api_key || explicitFallbackEndpoint.base_url) {
    return {
      ...explicitFallbackEndpoint,
      model: explicitFallbackModel || config.llm?.fallback_model || config.llm?.model || null
    };
  }

  if (process.env.MINIMAX_API_KEY && process.env.OPENAI_API_KEY && process.env.OPENAI_BASE_URL) {
    return {
      api_key: process.env.OPENAI_API_KEY,
      base_url: process.env.OPENAI_BASE_URL,
      model: process.env.DEEPSEEK_MODEL || process.env.LLM_MODEL || config.llm?.fallback_model || config.llm?.model || "deepseek-v4-flash"
    };
  }

  return {
    api_key: null,
    base_url: null,
    model: explicitFallbackModel || config.llm?.fallback_model || null
  };
}

export function applyEnvironmentConfig(config) {
  const patch = {};
  const existingImageConfig = config.image_generation || {};
  const existingImageProvider = existingImageConfig.provider || "openai";
  if (process.env.AGENT_PORT) patch.port = Number(process.env.AGENT_PORT);
  const primaryLlm = buildPrimaryLlmConfig(config);
  const fallbackLlm = buildFallbackLlmConfig(config);
  const imageProvider = process.env.IMAGE_GENERATION_PROVIDER
    || process.env.OPENAI_IMAGE_PROVIDER
    || config.image_generation?.provider
    || "openai";
  patch.llm = {
    api_key: primaryLlm.api_key,
    base_url: primaryLlm.base_url,
    model: primaryLlm.model,
    fallback_api_key: fallbackLlm.api_key,
    fallback_base_url: fallbackLlm.base_url,
    fallback_model: fallbackLlm.model,
    timeout_ms: process.env.LLM_TIMEOUT_MS ? Number(process.env.LLM_TIMEOUT_MS) : config.llm?.timeout_ms,
    temperature: process.env.LLM_TEMPERATURE ? Number(process.env.LLM_TEMPERATURE) : config.llm?.temperature,
    max_completion_tokens: process.env.LLM_MAX_COMPLETION_TOKENS
      ? Number(process.env.LLM_MAX_COMPLETION_TOKENS)
      : config.llm?.max_completion_tokens,
    reasoning_effort: process.env.LLM_REASONING_EFFORT || config.llm?.reasoning_effort || null
  };
  patch.image_generation = {
    provider: imageProvider,
    enabled: process.env.IMAGE_GENERATION_ENABLED
      ? process.env.IMAGE_GENERATION_ENABLED !== "false"
      : process.env.OPENAI_IMAGE_ENABLED
        ? process.env.OPENAI_IMAGE_ENABLED !== "false"
      : config.image_generation?.enabled,
    auto_generate_wechat_cover: process.env.OPENAI_IMAGE_AUTO_WECHAT_COVER
      ? process.env.OPENAI_IMAGE_AUTO_WECHAT_COVER !== "false"
      : config.image_generation?.auto_generate_wechat_cover,
    api_key: imageProvider === "minimax"
      ? (process.env.MINIMAX_IMAGE_API_KEY || process.env.MINIMAX_API_KEY || (existingImageProvider === "minimax" ? existingImageConfig.api_key : null))
      : (process.env.OPENAI_IMAGE_API_KEY || (existingImageProvider === "openai" ? existingImageConfig.api_key : null)),
    base_url: imageProvider === "minimax"
      ? (process.env.MINIMAX_IMAGE_BASE_URL || (existingImageProvider === "minimax" ? existingImageConfig.base_url : null) || "https://api.minimaxi.com/v1")
      : (process.env.OPENAI_IMAGE_BASE_URL || (existingImageProvider === "openai" ? existingImageConfig.base_url : null) || "https://api.openai.com/v1"),
    model: imageProvider === "minimax"
      ? (process.env.MINIMAX_IMAGE_MODEL || (existingImageProvider === "minimax" ? existingImageConfig.model : null) || "image-01")
      : (process.env.OPENAI_IMAGE_MODEL || (existingImageProvider === "openai" ? existingImageConfig.model : null) || "gpt-image-2"),
    size: process.env.OPENAI_IMAGE_SIZE || existingImageConfig.size || "1536x1024",
    aspect_ratio: process.env.IMAGE_GENERATION_ASPECT_RATIO || existingImageConfig.aspect_ratio || "16:9",
    quality: process.env.OPENAI_IMAGE_QUALITY || existingImageConfig.quality || "medium",
    background: process.env.OPENAI_IMAGE_BACKGROUND || existingImageConfig.background || "opaque",
    output_format: process.env.OPENAI_IMAGE_OUTPUT_FORMAT || existingImageConfig.output_format || "png",
    response_format: process.env.IMAGE_GENERATION_RESPONSE_FORMAT || existingImageConfig.response_format || "base64",
    prompt_optimizer: process.env.MINIMAX_IMAGE_PROMPT_OPTIMIZER
      ? process.env.MINIMAX_IMAGE_PROMPT_OPTIMIZER !== "false"
      : existingImageConfig.prompt_optimizer
  };
  if (process.env.FIRECRAWL_API_KEY) {
    patch.search_provider = {
      provider: "firecrawl",
      api_url: process.env.FIRECRAWL_API_URL || "https://api.firecrawl.dev"
    };
  } else {
    patch.search_provider = {
      provider: "mock",
      api_url: null
    };
  }
  patch.wechat_service_account = {
    app_id: process.env.WECHAT_APP_ID || config.wechat_service_account?.app_id || null,
    app_secret: process.env.WECHAT_APP_SECRET || config.wechat_service_account?.app_secret || null,
    default_thumb_media_id: process.env.WECHAT_DEFAULT_THUMB_MEDIA_ID || config.wechat_service_account?.default_thumb_media_id || null,
    mode: process.env.WECHAT_PUBLISH_MODE || config.wechat_service_account?.mode,
    publish_api_base_url: process.env.WECHAT_PUBLISH_API_BASE_URL || config.wechat_service_account?.publish_api_base_url
  };
  return mergeDeep(config, patch);
}

export function resolveAppPath(input, appRoot = APP_ROOT) {
  if (!input) return appRoot;
  if (path.isAbsolute(input)) return input;
  return path.resolve(appRoot, input);
}

export function resolveKnowledgePaths(config, appRoot = APP_ROOT) {
  return (config.knowledge_paths || []).map((item) => resolveAppPath(item, appRoot));
}

export function sanitizeConfigForOutput(config = {}) {
  const cloned = structuredClone(config);
  if (cloned.llm?.api_key) cloned.llm.api_key = maskSecret(cloned.llm.api_key);
  if (cloned.llm?.fallback_api_key) cloned.llm.fallback_api_key = maskSecret(cloned.llm.fallback_api_key);
  if (cloned.image_generation?.api_key) cloned.image_generation.api_key = maskSecret(cloned.image_generation.api_key);
  if (cloned.wechat_service_account?.app_secret) {
    cloned.wechat_service_account.app_secret = maskSecret(cloned.wechat_service_account.app_secret);
  }
  return cloned;
}
