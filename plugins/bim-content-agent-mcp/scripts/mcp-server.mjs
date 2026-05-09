import { spawn } from "node:child_process";
import { access, readFile } from "node:fs/promises";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PLUGIN_ROOT = path.resolve(__dirname, "..");
const REPO_ROOT = path.resolve(PLUGIN_ROOT, "../..");
const APP_ROOT = process.env.BIM_AGENT_APP_ROOT || REPO_ROOT;
const APP_BASE_URL = process.env.BIM_AGENT_BASE_URL || "http://127.0.0.1:4017";
const APP_PORT = Number(new URL(APP_BASE_URL).port || 4017);
const APP_START_COMMAND = process.env.BIM_AGENT_START_COMMAND || "npm";
const AUTO_START = process.env.BIM_AGENT_AUTO_START !== "false";

const OPERATING_PROMPT_PATH = path.join(APP_ROOT, "docs/master-agent-operating-prompt.md");
const COMPANY_CONTEXT_PATH = path.join(APP_ROOT, "docs/company-context-for-agent.md");

let startupPromise = null;

async function fileExists(filePath) {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
}

function toolText(title, payload) {
  return `${title}\n\n${JSON.stringify(payload, null, 2)}`;
}

function okResult(title, payload) {
  return {
    content: [{ type: "text", text: toolText(title, payload) }],
    structuredContent: payload
  };
}

function errorResult(message, detail = {}) {
  return {
    content: [{ type: "text", text: toolText(message, detail) }],
    structuredContent: {
      ok: false,
      error: message,
      ...detail
    },
    isError: true
  };
}

async function fetchJson(endpoint, { method = "GET", body, timeoutMs = 15000 } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(new URL(endpoint, APP_BASE_URL), {
      method,
      headers: body ? { "content-type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error(data.error || `${method} ${endpoint} failed with HTTP ${response.status}`);
      error.statusCode = response.status;
      error.payload = data;
      throw error;
    }
    return data;
  } finally {
    clearTimeout(timer);
  }
}

async function checkServiceOnce() {
  return fetchJson("/agent/status", { method: "GET", timeoutMs: 2500 });
}

function spawnAgentService() {
  const command = process.platform === "win32" && APP_START_COMMAND === "npm" ? "npm.cmd" : APP_START_COMMAND;
  const child = spawn(command, ["start"], {
    cwd: APP_ROOT,
    detached: true,
    stdio: "ignore",
    env: {
      ...process.env,
      AGENT_PORT: String(APP_PORT)
    }
  });
  child.unref();
}

async function ensureServiceReady() {
  try {
    return await checkServiceOnce();
  } catch (initialError) {
    if (!AUTO_START) {
      throw initialError;
    }

    if (!startupPromise) {
      startupPromise = (async () => {
        const packageJsonPath = path.join(APP_ROOT, "package.json");
        if (!await fileExists(packageJsonPath)) {
          throw new Error(`BIM agent app not found at ${APP_ROOT}`);
        }

        spawnAgentService();
        for (let attempt = 0; attempt < 15; attempt += 1) {
          await delay(2000);
          try {
            return await checkServiceOnce();
          } catch {
            // keep polling
          }
        }

        throw new Error(`BIM agent service did not become ready at ${APP_BASE_URL}`);
      })().finally(() => {
        startupPromise = null;
      });
    }

    return startupPromise;
  }
}

async function apiGet(endpoint, query = null) {
  await ensureServiceReady();
  const suffix = query ? `?${new URLSearchParams(query).toString()}` : "";
  return fetchJson(`${endpoint}${suffix}`);
}

async function apiPost(endpoint, body = {}) {
  await ensureServiceReady();
  return fetchJson(endpoint, { method: "POST", body });
}

async function apiPatch(endpoint, body = {}) {
  await ensureServiceReady();
  return fetchJson(endpoint, { method: "PATCH", body });
}

async function readMarkdown(filePath) {
  return readFile(filePath, "utf8");
}

const server = new McpServer(
  {
    name: "bim-content-agent-mcp",
    version: "0.1.0"
  },
  {
    instructions: [
      "This MCP server bridges the Zhuoyu Smart BIM Content Agent HTTP service into master-agent tools.",
      "Read bim-agent://docs/master-agent-operating-prompt before autonomous orchestration if you do not already know the workflow.",
      "Preferred article workflow: check status -> check wechat -> search -> generate article -> review decision -> generate template -> publish.",
      "If search_provider is mock or readiness.production_ready is false, do not treat the output as a production-ready publish flow without explicit review."
    ].join(" ")
  }
);

server.registerResource(
  "master-agent-operating-prompt",
  "bim-agent://docs/master-agent-operating-prompt",
  {
    title: "BIM Content Agent Operating Prompt",
    description: "Primary operating interface for the master agent.",
    mimeType: "text/markdown"
  },
  async (uri) => ({
    contents: [{
      uri: uri.href,
      text: await readMarkdown(OPERATING_PROMPT_PATH)
    }]
  })
);

server.registerResource(
  "company-context",
  "bim-agent://docs/company-context",
  {
    title: "Zhuoyu Smart Company Context",
    description: "Detailed company context distilled for agent use.",
    mimeType: "text/markdown"
  },
  async (uri) => ({
    contents: [{
      uri: uri.href,
      text: await readMarkdown(COMPANY_CONTEXT_PATH)
    }]
  })
);

server.registerPrompt(
  "bim-article-module-interface",
  {
    title: "BIM Article Module Interface",
    description: "Load the BIM article module operating interface before orchestration.",
    argsSchema: {
      goal: z.string().optional().describe("Optional current task or publish goal.")
    }
  },
  async ({ goal }) => {
    const prompt = await readMarkdown(OPERATING_PROMPT_PATH);
    const goalText = goal ? `\n\nCurrent goal: ${goal}` : "";
    return {
      messages: [
        {
          role: "user",
          content: {
            type: "text",
            text: `${prompt}${goalText}`
          }
        }
      ]
    };
  }
);

server.registerTool(
  "bim_agent_status",
  {
    title: "BIM Agent Status",
    description: "Return readiness, counts, models, recent runs, and operational diagnostics for the BIM Content Agent.",
    inputSchema: z.object({}),
    annotations: {
      readOnlyHint: true,
      idempotentHint: true
    }
  },
  async () => {
    try {
      const status = await apiGet("/agent/status");
      return okResult("BIM Content Agent status", status);
    } catch (error) {
      return errorResult("Failed to read BIM agent status.", {
        message: error.message,
        base_url: APP_BASE_URL
      });
    }
  }
);

server.registerTool(
  "bim_agent_capabilities",
  {
    title: "BIM Agent Capabilities",
    description: "Return the capability matrix exposed by the BIM Content Agent.",
    inputSchema: z.object({}),
    annotations: {
      readOnlyHint: true,
      idempotentHint: true
    }
  },
  async () => {
    try {
      const capabilities = await apiGet("/agent/capabilities");
      return okResult("BIM Content Agent capabilities", capabilities);
    } catch (error) {
      return errorResult("Failed to read BIM agent capabilities.", {
        message: error.message
      });
    }
  }
);

server.registerTool(
  "bim_agent_wechat_check",
  {
    title: "BIM Agent WeChat Check",
    description: "Check whether the BIM Content Agent can talk to the WeChat draftbox APIs with current credentials and whitelist state.",
    inputSchema: z.object({}),
    annotations: {
      readOnlyHint: true,
      idempotentHint: true
    }
  },
  async () => {
    try {
      const result = await apiPost("/agent/wechat/check");
      return okResult("BIM Content Agent WeChat connectivity", result);
    } catch (error) {
      return errorResult("WeChat connectivity check failed.", {
        message: error.message,
        payload: error.payload || null
      });
    }
  }
);

server.registerTool(
  "bim_agent_import_wechat_history",
  {
    title: "Import WeChat History",
    description: "Import the company's published WeChat history using the local Chrome login state, then refresh style profile context.",
    inputSchema: z.object({
      publishUrl: z.string().url().optional().describe("The mp.weixin publish-history page URL."),
      articleLimit: z.number().int().min(1).max(100).optional(),
      hydrateLimit: z.number().int().min(0).max(20).optional(),
      hydrateContent: z.boolean().optional(),
      profileDirectory: z.string().optional()
    })
  },
  async (args) => {
    try {
      const result = await apiPost("/runs/import-wechat-history", args);
      return okResult("WeChat history imported", result);
    } catch (error) {
      return errorResult("Failed to import WeChat history.", {
        message: error.message,
        payload: error.payload || null
      });
    }
  }
);

server.registerTool(
  "bim_agent_search",
  {
    title: "Search BIM Sources",
    description: "Run the BIM source search pipeline, produce insights and topic candidates, and refresh style profile context.",
    inputSchema: z.object({})
  },
  async () => {
    try {
      const result = await apiPost("/runs/search");
      return okResult("BIM search pipeline completed", result);
    } catch (error) {
      return errorResult("Failed to run BIM search pipeline.", {
        message: error.message,
        payload: error.payload || null
      });
    }
  }
);

server.registerTool(
  "bim_agent_list_sources",
  {
    title: "List BIM Sources",
    description: "List collected source articles from the BIM Content Agent.",
    inputSchema: z.object({
      limit: z.number().int().min(1).max(100).optional()
    }),
    annotations: {
      readOnlyHint: true,
      idempotentHint: true
    }
  },
  async ({ limit }) => {
    try {
      const result = await apiGet("/sources");
      const sources = typeof limit === "number" ? result.sources.slice(0, limit) : result.sources;
      return okResult("Collected BIM sources", { sources });
    } catch (error) {
      return errorResult("Failed to list source articles.", {
        message: error.message
      });
    }
  }
);

server.registerTool(
  "bim_agent_list_insights",
  {
    title: "List BIM Insights",
    description: "List analysis records derived from collected BIM sources.",
    inputSchema: z.object({
      limit: z.number().int().min(1).max(100).optional()
    }),
    annotations: {
      readOnlyHint: true,
      idempotentHint: true
    }
  },
  async ({ limit }) => {
    try {
      const result = await apiGet("/insights");
      const insights = typeof limit === "number" ? result.insights.slice(0, limit) : result.insights;
      return okResult("BIM source insights", { insights });
    } catch (error) {
      return errorResult("Failed to list insights.", {
        message: error.message
      });
    }
  }
);

server.registerTool(
  "bim_agent_list_topics",
  {
    title: "List Topic Candidates",
    description: "List current article topic candidates scored by the BIM Content Agent.",
    inputSchema: z.object({
      limit: z.number().int().min(1).max(20).optional()
    }),
    annotations: {
      readOnlyHint: true,
      idempotentHint: true
    }
  },
  async ({ limit }) => {
    try {
      const result = await apiGet("/topics");
      const topics = typeof limit === "number" ? result.topics.slice(0, limit) : result.topics;
      return okResult("BIM topic candidates", { topics });
    } catch (error) {
      return errorResult("Failed to list topic candidates.", {
        message: error.message
      });
    }
  }
);

server.registerTool(
  "bim_agent_generate_article",
  {
    title: "Generate BIM Article Draft",
    description: "Generate a new BIM WeChat article draft from the selected or top-ranked topic candidate.",
    inputSchema: z.object({
      topicId: z.string().optional().describe("Optional topic candidate ID.")
    })
  },
  async ({ topicId }) => {
    try {
      const result = await apiPost("/runs/generate-article", topicId ? { topic_id: topicId } : {});
      return okResult("BIM article draft generated", result);
    } catch (error) {
      return errorResult("Failed to generate BIM article draft.", {
        message: error.message,
        payload: error.payload || null
      });
    }
  }
);

server.registerTool(
  "bim_agent_list_drafts",
  {
    title: "List Drafts",
    description: "List article drafts, optionally filtered by type or status.",
    inputSchema: z.object({
      contentType: z.string().optional(),
      status: z.string().optional(),
      limit: z.number().int().min(1).max(100).optional()
    }),
    annotations: {
      readOnlyHint: true,
      idempotentHint: true
    }
  },
  async ({ contentType, status, limit }) => {
    try {
      const result = await apiGet("/drafts", {
        ...(contentType ? { type: contentType } : {}),
        ...(status ? { status } : {})
      });
      const drafts = typeof limit === "number" ? result.drafts.slice(0, limit) : result.drafts;
      return okResult("Current BIM drafts", { drafts });
    } catch (error) {
      return errorResult("Failed to list drafts.", {
        message: error.message
      });
    }
  }
);

server.registerTool(
  "bim_agent_patch_draft",
  {
    title: "Patch Draft",
    description: "Apply a direct patch to a draft before review or publication.",
    inputSchema: z.object({
      draftId: z.string(),
      patch: z.record(z.string(), z.any()),
      actor: z.string().optional()
    })
  },
  async ({ draftId, patch, actor }) => {
    try {
      const result = await apiPatch(`/drafts/${encodeURIComponent(draftId)}`, {
        ...patch,
        ...(actor ? { actor } : {})
      });
      return okResult("Draft patched", result);
    } catch (error) {
      return errorResult("Failed to patch draft.", {
        message: error.message,
        payload: error.payload || null
      });
    }
  }
);

server.registerTool(
  "bim_agent_request_review",
  {
    title: "Request Review",
    description: "Move a draft into review and create a structured review request for the master agent.",
    inputSchema: z.object({
      draftId: z.string()
    })
  },
  async ({ draftId }) => {
    try {
      const result = await apiPost(`/drafts/${encodeURIComponent(draftId)}/review-request`);
      return okResult("Review request created", result);
    } catch (error) {
      return errorResult("Failed to create review request.", {
        message: error.message,
        payload: error.payload || null
      });
    }
  }
);

server.registerTool(
  "bim_agent_review_decision",
  {
    title: "Review Decision",
    description: "Approve, revise, reject, or allow auto-publish for a draft under master-agent control.",
    inputSchema: z.object({
      draftId: z.string(),
      decision: z.enum(["approve", "revise", "reject", "auto_publish_allowed"]),
      comments: z.string().optional(),
      requiredChanges: z.array(z.string()).optional(),
      riskLevel: z.enum(["low", "medium", "high"]).optional(),
      publishTime: z.string().optional(),
      automationPolicyUpdate: z.string().optional(),
      actor: z.string().optional()
    })
  },
  async ({ draftId, decision, comments, requiredChanges, riskLevel, publishTime, automationPolicyUpdate, actor }) => {
    try {
      const result = await apiPost(`/drafts/${encodeURIComponent(draftId)}/review-decision`, {
        decision,
        comments,
        required_changes: requiredChanges,
        risk_level: riskLevel,
        publish_time: publishTime,
        automation_policy_update: automationPolicyUpdate,
        actor
      });
      return okResult("Review decision recorded", result);
    } catch (error) {
      return errorResult("Failed to submit review decision.", {
        message: error.message,
        payload: error.payload || null
      });
    }
  }
);

server.registerTool(
  "bim_agent_generate_template",
  {
    title: "Generate WeChat Template",
    description: "Generate the branded WeChat article template and cover assets for an approved draft.",
    inputSchema: z.object({
      draftId: z.string()
    })
  },
  async ({ draftId }) => {
    try {
      const result = await apiPost(`/drafts/${encodeURIComponent(draftId)}/template`);
      return okResult("WeChat template generated", result);
    } catch (error) {
      return errorResult("Failed to generate WeChat template.", {
        message: error.message,
        payload: error.payload || null
      });
    }
  }
);

server.registerTool(
  "bim_agent_publish_draft",
  {
    title: "Publish Draft To WeChat",
    description: "Push a template-ready draft into the configured publishing adapter, usually the WeChat draftbox.",
    inputSchema: z.object({
      draftId: z.string()
    })
  },
  async ({ draftId }) => {
    try {
      const result = await apiPost(`/drafts/${encodeURIComponent(draftId)}/publish`);
      return okResult("Draft submitted to publish adapter", result);
    } catch (error) {
      return errorResult("Failed to publish draft.", {
        message: error.message,
        payload: error.payload || null
      });
    }
  }
);

const transport = new StdioServerTransport();
await server.connect(transport);
