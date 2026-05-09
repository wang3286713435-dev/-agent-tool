import { createHash, randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

export function nowIso() {
  return new Date().toISOString();
}

export function makeId(prefix) {
  return `${prefix}_${randomUUID().slice(0, 8)}`;
}

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function uniqueBy(items, getKey) {
  const seen = new Set();
  return items.filter((item) => {
    const key = String(getKey(item) || "").trim().toLowerCase();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function toSlug(input) {
  return String(input || "")
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80) || "bim-insight";
}

export function mergeDeep(base, patch) {
  if (!patch || typeof patch !== "object" || Array.isArray(patch)) return patch;
  const output = { ...(base || {}) };
  for (const [key, value] of Object.entries(patch)) {
    if (value && typeof value === "object" && !Array.isArray(value)) {
      output[key] = mergeDeep(output[key], value);
    } else {
      output[key] = value;
    }
  }
  return output;
}

export function pick(obj, keys) {
  return Object.fromEntries(keys.map((key) => [key, obj?.[key]]).filter(([, value]) => value !== undefined));
}

export function containsAny(text, terms = []) {
  const haystack = String(text || "").toLowerCase();
  return terms.some((term) => haystack.includes(String(term).toLowerCase()));
}

export function scoreByTerms(text, terms = []) {
  const haystack = String(text || "").toLowerCase();
  return terms.reduce((score, term) => {
    const normalized = String(term).toLowerCase();
    return score + (haystack.includes(normalized) ? 1 : 0);
  }, 0);
}

export function sentenceLimit(text, maxLength = 180) {
  const cleaned = String(text || "").replace(/\s+/g, " ").trim();
  if (cleaned.length <= maxLength) return cleaned;
  return `${cleaned.slice(0, maxLength - 1)}…`;
}

export async function writeTextFile(filePath, text) {
  await mkdir(path.dirname(filePath), { recursive: true });
  await writeFile(filePath, text, "utf8");
}

export function hashText(text) {
  return createHash("sha256").update(String(text || "")).digest("hex").slice(0, 16);
}

export function getNestedValue(source, keyPath) {
  return String(keyPath || "")
    .split(".")
    .filter(Boolean)
    .reduce((current, segment) => current?.[segment], source);
}

export function capturePatchValues(source, patch) {
  if (!patch || typeof patch !== "object" || Array.isArray(patch)) {
    return source;
  }

  const snapshot = {};
  for (const [key, value] of Object.entries(patch)) {
    if (value && typeof value === "object" && !Array.isArray(value)) {
      snapshot[key] = capturePatchValues(source?.[key], value);
    } else {
      snapshot[key] = source?.[key];
    }
  }
  return snapshot;
}

export function formatShanghaiTime(dateInput) {
  if (!dateInput) return null;
  const date = new Date(dateInput);
  if (Number.isNaN(date.getTime())) return null;
  const parts = new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  }).formatToParts(date);
  const hour = parts.find((part) => part.type === "hour")?.value || "10";
  const minute = parts.find((part) => part.type === "minute")?.value || "00";
  return `${hour}:${minute}`;
}

export function maskSecret(value) {
  const raw = String(value || "").trim();
  if (!raw) return null;
  if (raw.length <= 8) return "********";
  return `${raw.slice(0, 4)}...${raw.slice(-4)}`;
}

export function routeKey(method, pathname) {
  return `${method.toUpperCase()} ${pathname}`;
}

export async function readJsonRequest(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const raw = Buffer.concat(chunks).toString("utf8");
  if (!raw.trim()) return {};
  try {
    return JSON.parse(raw);
  } catch (error) {
    error.statusCode = 400;
    error.publicMessage = "Request body must be valid JSON.";
    throw error;
  }
}

export function sendJson(res, statusCode, data) {
  const body = JSON.stringify(data, null, 2);
  res.writeHead(statusCode, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store"
  });
  res.end(body);
}

export function sendHtml(res, html) {
  res.writeHead(200, {
    "content-type": "text/html; charset=utf-8",
    "cache-control": "no-store"
  });
  res.end(html);
}
