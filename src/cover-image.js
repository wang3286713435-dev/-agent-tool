import path from "node:path";
import { mkdir, writeFile } from "node:fs/promises";
import { makeId, nowIso, writeTextFile } from "./utils.js";

function buildWechatCoverPrompt(draft, config, styleProfile) {
  const businessTerms = styleProfile?.business_terms || config.style_policy?.business_terms || [];
  const preferredTone = config.template_policy?.highlight_tone || "专业工程感";
  const basePrompt = String(draft.content?.cover_image_prompt || "").trim();

  return [
    "为微信服务号文章生成一张横版封面图。",
    `文章标题：${draft.content?.title || draft.title}`,
    `文章摘要：${draft.content?.summary || ""}`,
    basePrompt ? `已有封面提示：${basePrompt}` : null,
    `视觉方向：${preferredTone}，蓝白科技风，建筑空间数字化，信息可信，企业专业内容封面，不要卡通，不要夸张海报风。`,
    businessTerms.length ? `需要体现的业务关键词：${businessTerms.slice(0, 6).join("、")}` : null,
    "横版构图，适合微信公众号封面，主体清晰，层次简洁，可包含BIM模型、建筑体块、资料目录、设备点位、运营驾驶舱等元素。",
    "请做成更像企业技术文章封面，而不是营销海报或科幻电影海报。画面干净、克制、专业，有系统感和工程可信度。",
    "建议保留一侧留白，方便后续叠加文章标题。优先使用深蓝到浅蓝渐变、浅色科技底纹或低对比网格秩序，但不要过暗。",
    "参考卓羽智能设计规范：不是赛博朋克，不是霓虹炫技，不做强光效粒子堆砌，不做夸张概念图，要像懂建筑、懂工程、懂交付的公司内容封面。",
    "建筑模型请尽量规整、可信、偏工程表达，空间层级明确，局部可叠加轻量化界面框、指标线、节点标注，但不要出现大段文字。",
    "不要出现大段中文文字，不要水印，不要二维码，不要人物特写，不要夸张紫色或荧光配色。"
  ].filter(Boolean).join("\n");
}

function resolveImageConfig(config = {}) {
  const imageConfig = config.image_generation || {};
  const provider = imageConfig.provider || "openai";
  const llmBaseUrl = String(config.llm?.base_url || "");
  const llmApiKey = config.llm?.api_key || null;
  const canReuseMiniMaxKey = provider === "minimax" && /minimax|minimaxi/i.test(llmBaseUrl) && llmApiKey;

  return {
    ...imageConfig,
    provider,
    api_key: imageConfig.api_key || (canReuseMiniMaxKey ? llmApiKey : null)
  };
}

function imageOutputPaths(exportRoot, provider, outputFormat) {
  const coverId = makeId("cover");
  const extension = outputFormat === "jpeg" ? "jpg" : (outputFormat || "png");
  const outputDir = path.join(exportRoot, "exports/wechat-covers");
  return {
    coverId,
    outputDir,
    imagePath: path.join(outputDir, `${coverId}.${extension}`),
    promptPath: path.join(outputDir, `${coverId}.prompt.txt`)
  };
}

function joinApiPath(baseUrl, pathname) {
  return `${String(baseUrl || "").replace(/\/$/, "")}${pathname}`;
}

async function fetchImageBytesFromUrl(url) {
  const response = await fetch(url);
  const arrayBuffer = await response.arrayBuffer();
  return Buffer.from(arrayBuffer);
}

async function saveGeneratedImage({ exportRoot, prompt, bytes, outputFormat }) {
  const { coverId, outputDir, imagePath, promptPath } = imageOutputPaths(exportRoot, "provider", outputFormat);
  await mkdir(outputDir, { recursive: true });
  await writeTextFile(promptPath, prompt);
  await writeFile(imagePath, bytes);
  return { coverId, imagePath, promptPath };
}

export async function generateOpenAiWechatCover(draft, { config, exportRoot, styleProfile }) {
  const imageConfig = resolveImageConfig(config);
  if (!imageConfig.enabled) {
    const error = new Error("Image generation is disabled.");
    error.code = "IMAGE_GENERATION_DISABLED";
    throw error;
  }
  if (!imageConfig.api_key) {
    const error = new Error("Missing OPENAI_IMAGE_API_KEY.");
    error.code = "OPENAI_IMAGE_API_KEY_MISSING";
    throw error;
  }

  const prompt = buildWechatCoverPrompt(draft, config, styleProfile);
  const body = {
    model: imageConfig.model || "gpt-image-2",
    prompt,
    size: imageConfig.size || "1536x1024",
    quality: imageConfig.quality || "medium",
    background: imageConfig.background || "opaque",
    output_format: imageConfig.output_format || "png"
  };

  const startedAt = Date.now();
  const response = await fetch(joinApiPath(imageConfig.base_url || "https://api.openai.com/v1", "/images/generations"), {
    method: "POST",
    headers: {
      authorization: `Bearer ${imageConfig.api_key}`,
      "content-type": "application/json"
    },
    body: JSON.stringify(body)
  });
  const payload = await response.json();
  if (!response.ok || payload.error) {
    const error = new Error(`OpenAI image generation failed: ${payload.error?.message || response.status}`);
    error.code = "OPENAI_IMAGE_GENERATION_FAILED";
    throw error;
  }

  const item = payload.data?.[0];
  if (!item) {
    const error = new Error("OpenAI image generation returned no image data.");
    error.code = "OPENAI_IMAGE_EMPTY";
    throw error;
  }

  let bytes;
  if (item.b64_json) {
    bytes = Buffer.from(item.b64_json, "base64");
  } else if (item.url) {
    bytes = await fetchImageBytesFromUrl(item.url);
  } else {
    const error = new Error("OpenAI image response contained neither b64_json nor url.");
    error.code = "OPENAI_IMAGE_UNSUPPORTED_RESPONSE";
    throw error;
  }

  const saved = await saveGeneratedImage({
    exportRoot,
    prompt,
    bytes,
    outputFormat: body.output_format
  });

  return {
    id: saved.coverId,
    provider: "openai",
    model: body.model,
    prompt,
    file_path: saved.imagePath,
    prompt_path: saved.promptPath,
    size: body.size,
    quality: body.quality,
    created_at: nowIso(),
    latency_ms: Date.now() - startedAt
  };
}

export async function generateMiniMaxWechatCover(draft, { config, exportRoot, styleProfile }) {
  const imageConfig = resolveImageConfig(config);
  if (!imageConfig.enabled) {
    const error = new Error("Image generation is disabled.");
    error.code = "IMAGE_GENERATION_DISABLED";
    throw error;
  }
  if (!imageConfig.api_key) {
    const error = new Error("Missing MINIMAX_IMAGE_API_KEY or MINIMAX_API_KEY.");
    error.code = "MINIMAX_IMAGE_API_KEY_MISSING";
    throw error;
  }

  const prompt = buildWechatCoverPrompt(draft, config, styleProfile);
  const body = {
    model: imageConfig.model || "image-01",
    prompt,
    aspect_ratio: imageConfig.aspect_ratio || "16:9",
    response_format: imageConfig.response_format || "base64",
    n: 1,
    prompt_optimizer: imageConfig.prompt_optimizer !== false
  };

  const startedAt = Date.now();
  const response = await fetch(joinApiPath(imageConfig.base_url || "https://api.minimax.io/v1", "/image_generation"), {
    method: "POST",
    headers: {
      authorization: `Bearer ${imageConfig.api_key}`,
      "content-type": "application/json"
    },
    body: JSON.stringify(body)
  });
  const payload = await response.json();
  const baseResp = payload.base_resp || {};
  if (!response.ok || (baseResp.status_code && baseResp.status_code !== 0)) {
    const error = new Error(`MiniMax image generation failed: ${baseResp.status_msg || response.status}`);
    error.code = "MINIMAX_IMAGE_GENERATION_FAILED";
    throw error;
  }

  const data = payload.data || {};
  let bytes;
  if (Array.isArray(data.image_base64) && data.image_base64[0]) {
    bytes = Buffer.from(data.image_base64[0], "base64");
  } else if (Array.isArray(data.image_urls) && data.image_urls[0]) {
    bytes = await fetchImageBytesFromUrl(data.image_urls[0]);
  } else if (data.image_url) {
    bytes = await fetchImageBytesFromUrl(data.image_url);
  } else {
    const error = new Error("MiniMax image generation returned no image data.");
    error.code = "MINIMAX_IMAGE_EMPTY";
    throw error;
  }

  const saved = await saveGeneratedImage({
    exportRoot,
    prompt,
    bytes,
    outputFormat: imageConfig.output_format || "png"
  });

  return {
    id: saved.coverId,
    provider: "minimax",
    model: body.model,
    prompt,
    file_path: saved.imagePath,
    prompt_path: saved.promptPath,
    size: body.aspect_ratio,
    quality: imageConfig.quality || "default",
    created_at: nowIso(),
    latency_ms: Date.now() - startedAt
  };
}

export async function generateWechatCoverImage(draft, options) {
  const provider = options?.config?.image_generation?.provider || "openai";
  if (provider === "minimax") {
    return generateMiniMaxWechatCover(draft, options);
  }
  return generateOpenAiWechatCover(draft, options);
}
