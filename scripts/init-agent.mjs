import { spawn } from "node:child_process";
import { copyFile, access } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_ROOT = path.resolve(__dirname, "..");
const PLUGIN_ROOT = path.join(APP_ROOT, "plugins/bim-content-agent-mcp");
const DEFAULT_BASE_URL = process.env.BIM_AGENT_BASE_URL || "http://127.0.0.1:4017";

function parseArgs(argv) {
  const flags = {
    json: false,
    noStart: false,
    skipPluginInstall: false,
    skipPluginTest: false,
    timeoutMs: 30000
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--json") flags.json = true;
    else if (arg === "--no-start") flags.noStart = true;
    else if (arg === "--skip-plugin-install") flags.skipPluginInstall = true;
    else if (arg === "--skip-plugin-test") flags.skipPluginTest = true;
    else if (arg === "--timeout-ms" && argv[index + 1]) {
      flags.timeoutMs = Number(argv[index + 1]) || flags.timeoutMs;
      index += 1;
    }
  }

  return flags;
}

function printLine(enabled, text) {
  if (!enabled) return;
  process.stdout.write(`${text}\n`);
}

async function pathExists(filePath) {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
}

export function summarizeEnvReadiness(env = process.env, runtimeConfig = null) {
  const configuredImageProvider = runtimeConfig?.image_generation?.provider || null;
  const configuredImageApiKey = runtimeConfig?.image_generation?.api_key || null;
  const configuredThumbMediaId = runtimeConfig?.wechat_service_account?.default_thumb_media_id || null;
  const imageProvider = configuredImageProvider
    || env.IMAGE_GENERATION_PROVIDER
    || env.OPENAI_IMAGE_PROVIDER
    || (env.MINIMAX_IMAGE_API_KEY || env.MINIMAX_IMAGE_MODEL || env.MINIMAX_API_KEY ? "minimax" : "openai");

  const llmConfigured = Boolean(
    env.MINIMAX_API_KEY
    || env.LLM_API_KEY
    || env.OPENAI_API_KEY
  );

  const imageKeyConfigured = imageProvider === "minimax"
    ? Boolean(configuredImageApiKey || env.MINIMAX_IMAGE_API_KEY || env.MINIMAX_API_KEY)
    : Boolean(configuredImageApiKey || env.OPENAI_IMAGE_API_KEY);

  const imageConfigured = Boolean(
    imageKeyConfigured
    || configuredThumbMediaId
    || env.WECHAT_DEFAULT_THUMB_MEDIA_ID
  );

  const wechatConfigured = Boolean(
    env.WECHAT_APP_ID
    && env.WECHAT_APP_SECRET
    && imageConfigured
  );

  const chromeConfigured = Boolean(env.CHROME_USER_DATA_DIR && env.CHROME_PROFILE);

  const blockers = [];
  if (!llmConfigured) blockers.push("缺少 LLM 配置（MINIMAX_API_KEY / OPENAI_API_KEY）");
  if (!env.WECHAT_APP_ID) blockers.push("缺少 WECHAT_APP_ID");
  if (!env.WECHAT_APP_SECRET) blockers.push("缺少 WECHAT_APP_SECRET");
  if (!imageConfigured) blockers.push("缺少封面配置（WECHAT_DEFAULT_THUMB_MEDIA_ID 或图像生成 Key）");

  const advisories = [];
  if (!env.FIRECRAWL_API_KEY) advisories.push("未配置 FIRECRAWL_API_KEY，搜索将回退到 mock 源");
  if (!chromeConfigured) advisories.push("未完整配置 Chrome 路径，公众号历史文章导入不可用");

  return {
    llmConfigured,
    wechatConfigured,
    imageConfigured,
    chromeConfigured,
    blockers,
    advisories
  };
}

async function runCommand(command, args, { cwd, quiet = false } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd,
      env: process.env,
      stdio: quiet ? ["ignore", "pipe", "pipe"] : "inherit",
      shell: false
    });

    let stdout = "";
    let stderr = "";

    if (quiet) {
      child.stdout?.on("data", (chunk) => { stdout += chunk.toString("utf8"); });
      child.stderr?.on("data", (chunk) => { stderr += chunk.toString("utf8"); });
    }

    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) {
        resolve({ stdout, stderr, code });
        return;
      }

      const error = new Error(`${command} ${args.join(" ")} exited with code ${code}`);
      error.code = code;
      error.stdout = stdout;
      error.stderr = stderr;
      reject(error);
    });
  });
}

async function copyEnvExampleIfNeeded() {
  const envPath = path.join(APP_ROOT, ".env");
  const examplePath = path.join(APP_ROOT, ".env.example");
  if (await pathExists(envPath)) {
    return { envCreated: false, envPath };
  }

  await copyFile(examplePath, envPath);
  return { envCreated: true, envPath };
}

function startServiceDetached(baseUrl) {
  const port = new URL(baseUrl).port || "4017";
  const command = process.platform === "win32" ? "npm.cmd" : "npm";
  const child = spawn(command, ["start"], {
    cwd: APP_ROOT,
    detached: true,
    stdio: "ignore",
    env: {
      ...process.env,
      AGENT_PORT: String(port)
    }
  });
  child.unref();
}

async function fetchJson(endpoint, { method = "GET", body, timeoutMs = 8000 } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(new URL(endpoint, DEFAULT_BASE_URL), {
      method,
      headers: body ? { "content-type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal
    });
    const json = await response.json().catch(() => ({}));
    return {
      ok: response.ok,
      status: response.status,
      body: json
    };
  } finally {
    clearTimeout(timer);
  }
}

async function waitForService(timeoutMs) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const result = await fetchJson("/agent/status", { timeoutMs: 2500 });
      if (result.ok) return result.body;
    } catch {
      // retry
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }

  const error = new Error(`Agent service did not become ready within ${timeoutMs}ms`);
  error.code = "AGENT_START_TIMEOUT";
  throw error;
}

function buildSummary({
  envCreated,
  envPath,
  envReadiness,
  pluginInstall = null,
  pluginTest = null,
  serviceStarted = false,
  status = null,
  llmCheck = null,
  wechatCheck = null
}) {
  return {
    ok: !envCreated && Boolean(status?.status === "ok"),
    app_root: APP_ROOT,
    plugin_root: PLUGIN_ROOT,
    env: {
      path: envPath,
      created_from_example: envCreated,
      readiness: envReadiness
    },
    plugin_install: pluginInstall,
    plugin_test: pluginTest,
    service_started: serviceStarted,
    agent_status: status,
    llm_check: llmCheck,
    wechat_check: wechatCheck,
    next_steps: envCreated
      ? [
          "已创建 .env，请先填写真实配置",
          "填写后重新运行 npm run init:agent",
          "主 Agent 首次接手前应阅读 AGENTS.md 与 docs/master-agent-operating-prompt.md"
        ]
      : [
          "确认 readiness.production_ready=true",
          "重启或重新加载主 Agent 宿主环境以读取 .agents/plugins/marketplace.json",
          "主 Agent 使用 MCP tools 而不是手写 HTTP 调用"
        ]
  };
}

async function main() {
  const flags = parseArgs(process.argv.slice(2));
  const verbose = !flags.json;

  printLine(verbose, "== BIM Content Agent init ==");

  const { envCreated, envPath } = await copyEnvExampleIfNeeded();
  if (envCreated) {
    printLine(verbose, `已从 .env.example 创建 ${envPath}`);
  } else {
    printLine(verbose, `发现环境文件：${envPath}`);
  }

  const envModule = await import("../src/env.js");
  envModule.loadEnvironmentFiles([path.join(APP_ROOT, ".env.local"), path.join(APP_ROOT, ".env")]);
  const { loadDefaultConfig } = await import("../src/config.js");
  const runtimeConfig = await loadDefaultConfig();
  const envReadiness = summarizeEnvReadiness(process.env, runtimeConfig);

  let pluginInstall = { ok: true, skipped: flags.skipPluginInstall };
  if (!flags.skipPluginInstall) {
    printLine(verbose, "安装 MCP 插件依赖...");
    await runCommand(process.platform === "win32" ? "npm.cmd" : "npm", ["install"], { cwd: PLUGIN_ROOT });
    pluginInstall = { ok: true, skipped: false };
  }

  if (envCreated) {
    const summary = buildSummary({
      envCreated,
      envPath,
      envReadiness,
      pluginInstall,
      pluginTest: null,
      serviceStarted: false,
      status: null,
      llmCheck: null,
      wechatCheck: null
    });
    if (flags.json) {
      process.stdout.write(`${JSON.stringify(summary, null, 2)}\n`);
    } else {
      printLine(true, "环境文件已创建，但还没有真实配置。请先填写 .env 再重新运行初始化脚本。");
      if (summary.env.readiness.blockers.length) {
        printLine(true, `阻塞项：\n- ${summary.env.readiness.blockers.join("\n- ")}`);
      }
      if (summary.env.readiness.advisories.length) {
        printLine(true, `提醒：\n- ${summary.env.readiness.advisories.join("\n- ")}`);
      }
    }
    process.exitCode = 2;
    return;
  }

  let status = null;
  let serviceStarted = false;
  try {
    const existing = await fetchJson("/agent/status", { timeoutMs: 2500 });
    if (existing.ok) {
      status = existing.body;
      printLine(verbose, "检测到 agent 服务已在运行。");
    }
  } catch {
    // ignored
  }

  if (!status && !flags.noStart) {
    printLine(verbose, "启动 agent 服务...");
    startServiceDetached(DEFAULT_BASE_URL);
    status = await waitForService(flags.timeoutMs);
    serviceStarted = true;
  }

  let llmCheck = null;
  let wechatCheck = null;
  if (status) {
    const llmResult = await fetchJson("/agent/llm/check", {
      method: "POST",
      body: {
        prompt: "请用一句话说明 BIM 数字化交付为什么必须服务后续运营。"
      }
    }).catch(() => null);
    llmCheck = llmResult?.body?.llm_check || null;

    const wechatResult = await fetchJson("/agent/wechat/check", {
      method: "POST"
    }).catch(() => null);
    wechatCheck = wechatResult?.body?.wechat_check || null;
  }

  let pluginTest = { ok: true, skipped: flags.skipPluginTest };
  if (!flags.skipPluginTest) {
    printLine(verbose, "验证 MCP 插件...");
    await runCommand(process.platform === "win32" ? "npm.cmd" : "npm", ["test"], { cwd: PLUGIN_ROOT });
    pluginTest = { ok: true, skipped: false };
  }

  const summary = buildSummary({
    envCreated,
    envPath,
    envReadiness,
    pluginInstall,
    pluginTest,
    serviceStarted,
    status,
    llmCheck,
    wechatCheck
  });

  if (flags.json) {
    process.stdout.write(`${JSON.stringify(summary, null, 2)}\n`);
    return;
  }

  printLine(true, "");
  printLine(true, "== Init Summary ==");
  printLine(true, `服务地址: ${DEFAULT_BASE_URL}`);
  printLine(true, `LLM 已配置: ${summary.env.readiness.llmConfigured ? "yes" : "no"}`);
  printLine(true, `微信发布已配置: ${summary.env.readiness.wechatConfigured ? "yes" : "no"}`);
  printLine(true, `Chrome 历史导入已配置: ${summary.env.readiness.chromeConfigured ? "yes" : "no"}`);
  if (summary.env.readiness.blockers.length) {
    printLine(true, `阻塞项：\n- ${summary.env.readiness.blockers.join("\n- ")}`);
  }
  if (summary.env.readiness.advisories.length) {
    printLine(true, `提醒：\n- ${summary.env.readiness.advisories.join("\n- ")}`);
  }
  if (summary.agent_status?.readiness) {
    printLine(true, `production_ready: ${summary.agent_status.readiness.production_ready}`);
  }
  printLine(true, "下一步：");
  for (const step of summary.next_steps) {
    printLine(true, `- ${step}`);
  }
}

const isDirectRun = process.argv[1]
  && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isDirectRun) {
  main().catch((error) => {
    process.stderr.write(`${error.stack || error.message}\n`);
    process.exitCode = 1;
  });
}
