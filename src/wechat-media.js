import path from "node:path";
import { readFile } from "node:fs/promises";

const IMAGE_MIME_TYPES = new Map([
  [".jpg", "image/jpeg"],
  [".jpeg", "image/jpeg"],
  [".png", "image/png"],
  [".gif", "image/gif"],
  [".bmp", "image/bmp"],
  [".webp", "image/webp"]
]);

function imageMimeTypeFor(filePath) {
  const ext = path.extname(String(filePath || "")).toLowerCase();
  return IMAGE_MIME_TYPES.get(ext) || "application/octet-stream";
}

export async function getWechatAccessToken(config) {
  const appId = config.wechat_service_account?.app_id;
  const appSecret = config.wechat_service_account?.app_secret;
  if (!appId || !appSecret) {
    const error = new Error("Missing WeChat AppID/AppSecret.");
    error.code = "WECHAT_CREDENTIALS_MISSING";
    throw error;
  }

  const apiBase = String(config.wechat_service_account?.publish_api_base_url || "https://api.weixin.qq.com").replace(/\/$/, "");
  const url = new URL(`${apiBase}/cgi-bin/token`);
  url.searchParams.set("appid", appId);
  url.searchParams.set("secret", appSecret);
  url.searchParams.set("grant_type", "client_credential");

  const response = await fetch(url, { method: "GET" });
  const payload = await response.json();
  if (!response.ok || payload.errcode) {
    const error = new Error(`WeChat access_token failed: ${payload.errcode || response.status} ${payload.errmsg || ""}`.trim());
    error.code = "WECHAT_ACCESS_TOKEN_FAILED";
    throw error;
  }
  return payload.access_token;
}

export async function checkWechatPublishConnection(config) {
  const startedAt = Date.now();
  const accessToken = await getWechatAccessToken(config);
  return {
    ok: true,
    mode: config.wechat_service_account?.mode || "manual_package",
    access_token_ok: true,
    latency_ms: Date.now() - startedAt,
    checked_at: new Date().toISOString(),
    app_id_suffix: config.wechat_service_account?.app_id
      ? String(config.wechat_service_account.app_id).slice(-6)
      : null,
    access_token_preview: accessToken ? `${String(accessToken).slice(0, 6)}...` : null
  };
}

export async function uploadWechatThumbImage(config, filePath) {
  if (!filePath) {
    const error = new Error("file_path is required.");
    error.statusCode = 400;
    throw error;
  }

  const resolvedPath = path.resolve(String(filePath));
  const bytes = await readFile(resolvedPath);
  const accessToken = await getWechatAccessToken(config);
  const apiBase = String(config.wechat_service_account?.publish_api_base_url || "https://api.weixin.qq.com").replace(/\/$/, "");
  const url = `${apiBase}/cgi-bin/material/add_material?access_token=${encodeURIComponent(accessToken)}&type=image`;

  const form = new FormData();
  form.set("media", new Blob([bytes], { type: imageMimeTypeFor(resolvedPath) }), path.basename(resolvedPath));

  const response = await fetch(url, {
    method: "POST",
    body: form
  });
  const payload = await response.json();
  if (!response.ok || payload.errcode) {
    const error = new Error(`WeChat add_material failed: ${payload.errcode || response.status} ${payload.errmsg || ""}`.trim());
    error.code = "WECHAT_ADD_MATERIAL_FAILED";
    throw error;
  }

  return {
    file_path: resolvedPath,
    media_id: payload.media_id,
    url: payload.url || null,
    type: "image"
  };
}
