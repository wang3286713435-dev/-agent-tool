import { execFile } from "node:child_process";
import { access, cp, mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { nowIso, sentenceLimit } from "./utils.js";

const execFileAsync = promisify(execFile);
const WECHAT_MOBILE_UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 16_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 MicroMessenger/8.0.40";
const DEFAULT_CHROME_PATHS = [
  process.env.CHROME_BINARY,
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Google Chrome Canary.app/Contents/MacOS/Google Chrome Canary",
  "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge"
].filter(Boolean);

function decodeHtmlEntities(input) {
  return String(input || "")
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(Number.parseInt(code, 16)))
    .replace(/&quot;/g, "\"")
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&");
}

function normalizeWhitespace(input) {
  return String(input || "").replace(/\r/g, "").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").replace(/[ \t]{2,}/g, " ").trim();
}

function stripHtml(input) {
  return normalizeWhitespace(
    decodeHtmlEntities(String(input || "")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/(p|section|h[1-6]|li|blockquote|div)>/gi, "\n")
      .replace(/<style[\s\S]*?<\/style>/gi, "")
      .replace(/<script[\s\S]*?<\/script>/gi, "")
      .replace(/<[^>]+>/g, " "))
  );
}

function pickMatch(text, patterns) {
  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match?.[1]) return match[1];
  }
  return null;
}

async function fileExists(filePath) {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
}

async function firstExisting(paths) {
  for (const filePath of paths) {
    if (filePath && await fileExists(filePath)) return filePath;
  }
  return null;
}

function publishTimestampToIso(timestamp) {
  const value = Number(timestamp);
  if (!Number.isFinite(value) || value <= 0) return null;
  return new Date(value * 1000).toISOString();
}

function extractBalancedDivById(html, elementId) {
  const idIndex = html.indexOf(`id="${elementId}"`);
  if (idIndex < 0) return "";

  const startIndex = html.lastIndexOf("<div", idIndex);
  if (startIndex < 0) return "";

  const openEnd = html.indexOf(">", startIndex);
  if (openEnd < 0) return "";

  let depth = 1;
  const tagPattern = /<\/?div\b[^>]*>/gi;
  tagPattern.lastIndex = openEnd + 1;
  let match;
  while ((match = tagPattern.exec(html))) {
    if (match[0].startsWith("</")) {
      depth -= 1;
      if (depth === 0) {
        return html.slice(openEnd + 1, match.index);
      }
    } else {
      depth += 1;
    }
  }

  return html.slice(openEnd + 1);
}

async function resolveChromeBinary(options = {}) {
  const direct = await firstExisting([options.chromeBinary, ...DEFAULT_CHROME_PATHS]);
  if (direct) return direct;

  const error = new Error("Chrome binary not found. Set CHROME_BINARY or install Google Chrome.");
  error.statusCode = 500;
  throw error;
}

async function resolveChromeUserDataDir(options = {}) {
  const homeDir = os.homedir();
  const direct = await firstExisting([
    options.chromeUserDataDir,
    process.env.CHROME_USER_DATA_DIR,
    path.join(homeDir, "Library/Application Support/Google/Chrome"),
    path.join(homeDir, "Library/Application Support/Microsoft Edge")
  ]);

  if (direct) return direct;

  const error = new Error("Chrome user data directory not found. Set CHROME_USER_DATA_DIR to continue.");
  error.statusCode = 500;
  throw error;
}

async function copyIfPresent(sourcePath, targetPath) {
  if (await fileExists(sourcePath)) {
    await cp(sourcePath, targetPath, { force: true, recursive: true });
  }
}

async function prepareChromeProfile(options = {}) {
  const chromeUserDataDir = await resolveChromeUserDataDir(options);
  const profileDirectory = options.profileDirectory || process.env.CHROME_PROFILE || "Default";
  const sourceProfileDir = path.join(chromeUserDataDir, profileDirectory);
  const tempUserDataDir = await mkdtemp(path.join(os.tmpdir(), "bim-agent-chrome-"));
  const targetProfileDir = path.join(tempUserDataDir, profileDirectory);

  await copyIfPresent(path.join(chromeUserDataDir, "Local State"), path.join(tempUserDataDir, "Local State"));
  await copyIfPresent(path.join(sourceProfileDir, "Cookies"), path.join(targetProfileDir, "Cookies"));
  await copyIfPresent(path.join(sourceProfileDir, "Network"), path.join(targetProfileDir, "Network"));
  await copyIfPresent(path.join(sourceProfileDir, "Preferences"), path.join(targetProfileDir, "Preferences"));
  await copyIfPresent(path.join(sourceProfileDir, "Secure Preferences"), path.join(targetProfileDir, "Secure Preferences"));

  return { tempUserDataDir, profileDirectory };
}

export function parseWechatPublishHistoryHtml(html) {
  const publishMarker = "publish_page =";
  const cgiDataMarker = "window.wx.cgiData =";
  const publishStart = html.indexOf(publishMarker);
  const cgiDataStart = publishStart >= 0 ? html.indexOf(cgiDataMarker, publishStart) : -1;

  if (publishStart < 0 || cgiDataStart < 0) {
    const error = new Error("Unable to locate publish history payload in WeChat page.");
    error.statusCode = 502;
    throw error;
  }

  const publishSection = html.slice(publishStart + publishMarker.length, cgiDataStart);
  const objectStart = publishSection.indexOf("{");
  const objectEnd = publishSection.lastIndexOf("};");
  const objectSource = objectStart >= 0 && objectEnd > objectStart
    ? publishSection.slice(objectStart, objectEnd + 1)
    : null;

  if (!objectSource) {
    const error = new Error("Unable to isolate publish history payload in WeChat page.");
    error.statusCode = 502;
    throw error;
  }

  const accountNickname = decodeHtmlEntities(
    pickMatch(html, [
      /real_nick_name_decode:\s*handlerNickname\("([^"]+)",\s*false\)/,
      /nick_name:\s*"([^"]+)"/,
      /var nickname = htmlDecode\("([^"]+)"\);/
    ]) || ""
  );
  const accountUsername = pickMatch(html, [/user_name:\s*"([^"]+)"/]) || null;
  const publishPage = JSON.parse(objectSource);
  const articles = [];

  for (const entry of publishPage.publish_list || []) {
    const publishInfo = typeof entry.publish_info === "string"
      ? JSON.parse(decodeHtmlEntities(entry.publish_info))
      : entry.publish_info;

    for (const appmsg of publishInfo?.appmsg_info || []) {
      const sentTimestamp = appmsg?.line_info?.send_time || publishInfo?.sent_info?.time || null;
      const url = String(appmsg.content_url || "").replace(/\\\//g, "/");
      articles.push({
        source: "wechat_service_account",
        account_nickname: accountNickname || null,
        account_username: accountUsername,
        history_id: `${publishInfo.msgid || "unknown"}:${appmsg.appmsgid || "unknown"}:${appmsg.itemidx || 1}`,
        msgid: publishInfo.msgid || null,
        appmsgid: appmsg.appmsgid || null,
        itemidx: appmsg.itemidx || 1,
        title: decodeHtmlEntities(appmsg.title || ""),
        url,
        digest: decodeHtmlEntities(appmsg.digest || ""),
        cover_url: String(appmsg.cover || appmsg.pic_cdn_url_16_9 || appmsg.pic_cdn_url_235_1 || "").replace(/\\\//g, "/"),
        read_num: Number(appmsg.read_num || 0),
        like_num: Number(appmsg.like_num || appmsg.old_like_num || 0),
        share_num: Number(appmsg.share_num || 0),
        comment_num: Number(appmsg.comment_num || 0),
        duration: Number(appmsg.duration || 0),
        is_deleted: Boolean(appmsg.is_deleted),
        can_modify: Boolean(appmsg.can_modify),
        published_at: publishTimestampToIso(sentTimestamp),
        fetched_at: nowIso(),
        content_html: null,
        content_text: null,
        content_word_count: null,
        content_fetched_at: null,
        content_fetch_error: null
      });
    }
  }

  return {
    account: {
      nickname: accountNickname || null,
      username: accountUsername
    },
    meta: {
      total_count: Number(publishPage.total_count || 0),
      publish_count: Number(publishPage.publish_count || 0),
      masssend_count: Number(publishPage.masssend_count || 0),
      featured_count: Number(publishPage.featured_count || 0),
      page_article_count: articles.length
    },
    articles
  };
}

export async function fetchWechatArticleContent(url) {
  const response = await fetch(url, {
    method: "GET",
    redirect: "follow",
    headers: {
      "user-agent": WECHAT_MOBILE_UA,
      "accept-language": "zh-CN,zh;q=0.9"
    }
  });

  if (!response.ok) {
    const error = new Error(`Failed to fetch WeChat article: ${response.status}`);
    error.statusCode = 502;
    throw error;
  }

  const html = await response.text();
  const title = decodeHtmlEntities(
    stripHtml(
      pickMatch(html, [
        /<h1[^>]*id="activity-name"[^>]*>[\s\S]*?<span[^>]*class="js_title_inner"[^>]*>([\s\S]*?)<\/span>/,
        /var msg_title = '([\s\S]*?)'\.html\(false\);/
      ]) || ""
    )
  );
  const accountNickname = decodeHtmlEntities(
    pickMatch(html, [
      /var nickname = htmlDecode\("([^"]+)"\);/,
      /<strong[^>]*class="profile_nickname"[^>]*>([\s\S]*?)<\/strong>/
    ]) || ""
  );
  const contentHtml = extractBalancedDivById(html, "js_content");
  const contentText = stripHtml(contentHtml);
  const createTimestamp = pickMatch(html, [/var createTimestamp = '(\d+)';/]) || null;

  return {
    url,
    title: title || null,
    account_nickname: accountNickname || null,
    published_at: publishTimestampToIso(createTimestamp),
    content_html: contentHtml || null,
    content_text: contentText || null,
    excerpt: sentenceLimit(contentText, 220),
    content_word_count: contentText ? contentText.replace(/\s+/g, "").length : 0,
    fetched_at: nowIso()
  };
}

async function dumpWechatPublishHistoryHtml(options = {}) {
  const chromeBinary = await resolveChromeBinary(options);
  const publishUrl = options.publishUrl
    || process.env.WECHAT_PUBLISH_URL
    || "https://mp.weixin.qq.com/cgi-bin/appmsgpublish?sub=list&begin=0&count=10&lang=zh_CN";
  const { tempUserDataDir, profileDirectory } = await prepareChromeProfile(options);

  try {
    const args = [
      "--headless=new",
      "--disable-gpu",
      "--no-first-run",
      `--user-data-dir=${tempUserDataDir}`,
      `--profile-directory=${profileDirectory}`,
      `--virtual-time-budget=${options.virtualTimeBudgetMs || 12000}`,
      "--dump-dom",
      publishUrl
    ];
    const { stdout } = await execFileAsync(chromeBinary, args, {
      timeout: options.timeoutMs || 30000,
      maxBuffer: 32 * 1024 * 1024
    });

    if (!stdout.trim()) {
      const error = new Error("Chrome returned an empty DOM for the WeChat publish page.");
      error.statusCode = 502;
      throw error;
    }

    return stdout;
  } finally {
    await rm(tempUserDataDir, { recursive: true, force: true });
  }
}

export async function importWechatHistory(options = {}) {
  const parsed = parseWechatPublishHistoryHtml(
    options.historyHtml || await dumpWechatPublishHistoryHtml(options)
  );
  const articleLimit = Number.isFinite(Number(options.articleLimit))
    ? Math.max(1, Number(options.articleLimit))
    : parsed.articles.length;
  const hydrateLimit = options.hydrateContent === false
    ? 0
    : Number.isFinite(Number(options.hydrateLimit))
      ? Math.max(0, Number(options.hydrateLimit))
      : Math.min(articleLimit, 5);

  const articles = parsed.articles.slice(0, articleLimit);
  let hydratedCount = 0;

  for (let index = 0; index < Math.min(articles.length, hydrateLimit); index += 1) {
    const article = articles[index];
    try {
      const content = await fetchWechatArticleContent(article.url);
      Object.assign(article, {
        title: content.title || article.title,
        account_nickname: content.account_nickname || article.account_nickname,
        published_at: content.published_at || article.published_at,
        content_html: content.content_html,
        content_text: content.content_text,
        content_excerpt: content.excerpt,
        content_word_count: content.content_word_count,
        content_fetched_at: content.fetched_at
      });
      hydratedCount += 1;
    } catch (error) {
      article.content_fetch_error = error.message;
    }
  }

  return {
    account: parsed.account,
    meta: parsed.meta,
    summary: {
      imported_count: articles.length,
      hydrated_count: hydratedCount
    },
    articles
  };
}
