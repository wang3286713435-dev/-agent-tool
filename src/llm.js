import { setTimeout as delay } from "node:timers/promises";
import { nowIso, sentenceLimit } from "./utils.js";

function endpointFor(baseUrl) {
  const normalized = String(baseUrl || "https://api.openai.com/v1").replace(/\/$/, "");
  try {
    const url = new URL(normalized);
    if (url.hostname === "api.deepseek.com" && !/\/v1$/i.test(url.pathname)) {
      return `${normalized}/v1/chat/completions`;
    }
  } catch {
    // fall through
  }
  return `${normalized}/chat/completions`;
}

function safeJsonParse(text) {
  try {
    return JSON.parse(text);
  } catch {
    const fenced = text.match(/```json\s*([\s\S]*?)```/i)?.[1];
    if (fenced) {
      try {
        return JSON.parse(fenced);
      } catch {
        // fall through
      }
    }
    const objectMatch = text.match(/\{[\s\S]*\}$/);
    if (objectMatch) {
      try {
        return JSON.parse(objectMatch[0]);
      } catch {
        // fall through
      }
    }

    const balanced = extractBalancedJsonObject(text);
    if (balanced) {
      try {
        return JSON.parse(balanced);
      } catch {
        // fall through
      }
    }

    throw new Error("LLM response was not valid JSON.");
  }
}

function extractBalancedJsonObject(text) {
  const source = String(text || "");
  const start = source.indexOf("{");
  if (start < 0) return null;

  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let index = start; index < source.length; index += 1) {
    const char = source[index];

    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (char === "\\") {
        escaped = true;
      } else if (char === "\"") {
        inString = false;
      }
      continue;
    }

    if (char === "\"") {
      inString = true;
      continue;
    }

    if (char === "{") depth += 1;
    if (char === "}") depth -= 1;

    if (depth === 0) {
      return source.slice(start, index + 1);
    }
  }

  return null;
}

function extractText(payload) {
  return payload?.choices?.[0]?.message?.content
    || payload?.choices?.[0]?.text
    || "";
}

function stripReasoningArtifacts(text) {
  return String(text || "")
    .replace(/<think>[\s\S]*?<\/think>/gi, "")
    .replace(/<thinking>[\s\S]*?<\/thinking>/gi, "")
    .trim();
}

function instructionRoleForModel(model) {
  const normalized = String(model || "").toLowerCase();
  if (normalized.startsWith("gpt-5") || normalized.startsWith("o1") || normalized.startsWith("o3") || normalized.startsWith("o4")) {
    return "developer";
  }
  return "system";
}

function mockTrace(config, purpose, extra = {}) {
  return {
    provider: "mock",
    model: config.llm?.model || "mock-heuristic",
    prompt_version: config.llm?.prompt_version || "v1",
    latency_ms: 0,
    fallback_used: false,
    created_at: nowIso(),
    purpose,
    ...extra
  };
}

function providerNameFor(baseUrl) {
  const normalized = String(baseUrl || "").toLowerCase();
  if (normalized.includes("deepseek")) return "deepseek";
  if (normalized.includes("minimax")) return "minimax";
  if (normalized.includes("openai")) return "openai";
  return "openai_compatible";
}

export function createLlmRuntime(config) {
  const llmConfig = config.llm || {};
  const isConfigured = Boolean(llmConfig.api_key && llmConfig.base_url && llmConfig.model);

  async function callModel({ baseUrl, apiKey, model, system, prompt, temperature, timeoutMs }) {
    const startedAt = Date.now();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const instructionRole = instructionRoleForModel(model);
      const response = await fetch(endpointFor(baseUrl), {
        method: "POST",
        headers: {
          authorization: `Bearer ${apiKey}`,
          "content-type": "application/json"
        },
        body: JSON.stringify({
          model,
          temperature,
          ...(llmConfig.max_completion_tokens ? { max_completion_tokens: llmConfig.max_completion_tokens } : {}),
          ...(llmConfig.reasoning_effort ? { reasoning_effort: llmConfig.reasoning_effort } : {}),
          messages: [
            { role: instructionRole, content: system },
            { role: "user", content: prompt }
          ]
        }),
        signal: controller.signal
      });

      if (!response.ok) {
        throw new Error(`LLM request failed: ${response.status} ${sentenceLimit(await response.text(), 220)}`);
      }

      const payload = await response.json();
      return {
        text: stripReasoningArtifacts(extractText(payload)),
        latency_ms: Date.now() - startedAt
      };
    } finally {
      clearTimeout(timer);
    }
  }

  async function completeText({ purpose, system, prompt, temperature, mockText, onFallback }) {
    if (!isConfigured) {
      return {
        text: typeof mockText === "function" ? mockText() : String(mockText || ""),
        trace: mockTrace(config, purpose)
      };
    }

    const attempts = [
      {
        model: llmConfig.model,
        base_url: llmConfig.base_url,
        api_key: llmConfig.api_key,
        fallback_used: false
      }
    ];

    if (llmConfig.fallback_model || llmConfig.fallback_api_key || llmConfig.fallback_base_url) {
      const fallbackAttempt = {
        model: llmConfig.fallback_model || llmConfig.model,
        base_url: llmConfig.fallback_base_url || llmConfig.base_url,
        api_key: llmConfig.fallback_api_key || llmConfig.api_key,
        fallback_used: true
      };

      const isDuplicate = fallbackAttempt.model === attempts[0].model
        && fallbackAttempt.base_url === attempts[0].base_url
        && fallbackAttempt.api_key === attempts[0].api_key;

      if (!isDuplicate) {
        attempts.push(fallbackAttempt);
      }
    }

    const errors = [];
    for (const attempt of attempts) {
      try {
        const result = await callModel({
          baseUrl: attempt.base_url,
          apiKey: attempt.api_key,
          model: attempt.model,
          system,
          prompt,
          temperature: temperature ?? llmConfig.temperature ?? 0.35,
          timeoutMs: llmConfig.timeout_ms ?? 30000
        });
        if (attempt.fallback_used && onFallback) {
          await onFallback({
            type: "llm_model_fallback",
            from_model: llmConfig.model,
            to_model: attempt.model,
            from_base_url: llmConfig.base_url,
            to_base_url: attempt.base_url,
            purpose,
            errors
          });
        }
        return {
          text: result.text,
          trace: {
            provider: providerNameFor(attempt.base_url),
            model: attempt.model,
            base_url: attempt.base_url,
            prompt_version: llmConfig.prompt_version || "v1",
            latency_ms: result.latency_ms,
            fallback_used: attempt.fallback_used,
            created_at: nowIso(),
            purpose,
            errors
          }
        };
      } catch (error) {
        errors.push({ model: attempt.model, message: error.message });
        if (attempt.fallback_used) break;
        await delay(200);
      }
    }

    if (onFallback) {
      await onFallback({
        type: "llm_mock_fallback",
        purpose,
        errors
      });
    }

    return {
      text: typeof mockText === "function" ? mockText() : String(mockText || ""),
      trace: mockTrace(config, purpose, { fallback_used: true, errors })
    };
  }

  async function completeJson({ purpose, system, prompt, temperature, mockObject, onFallback }) {
    const response = await completeText({
      purpose,
      system: `${system}\n\n请只返回 JSON，不要添加解释、代码块或额外前后缀。`,
      prompt,
      temperature,
      mockText: () => JSON.stringify(typeof mockObject === "function" ? mockObject() : (mockObject || {}), null, 2),
      onFallback
    });

    if (response.trace.provider === "mock") {
      return {
        object: typeof mockObject === "function" ? mockObject() : (mockObject || {}),
        trace: response.trace
      };
    }

    try {
      return {
        object: safeJsonParse(response.text),
        trace: response.trace
      };
    } catch (error) {
      const repair = await completeText({
        purpose: `${purpose}_json_repair`,
        system: "你是 JSON 修复助手。请把用户给出的内容整理成合法 JSON，保持原意，不要补充事实，不要输出解释，只返回 JSON。",
        prompt: response.text,
        temperature: 0,
        mockText: () => JSON.stringify(typeof mockObject === "function" ? mockObject() : (mockObject || {}), null, 2),
        onFallback
      });

      if (repair.trace.provider !== "mock") {
        try {
          return {
            object: safeJsonParse(repair.text),
            trace: {
              ...response.trace,
              fallback_used: response.trace.fallback_used || repair.trace.fallback_used,
              json_repaired: true,
              repair_trace: repair.trace
            }
          };
        } catch (repairError) {
          if (onFallback) {
            await onFallback({
              type: "llm_json_repair_failed",
              purpose,
              error: repairError.message
            });
          }
        }
      }

      if (onFallback) {
        await onFallback({
          type: "llm_json_parse_fallback",
          purpose,
          error: error.message
        });
      }
      return {
        object: typeof mockObject === "function" ? mockObject() : (mockObject || {}),
        trace: {
          ...response.trace,
          fallback_used: true,
          parse_error: error.message
        }
      };
    }
  }

  return {
    isConfigured,
    completeText,
    completeJson,
    async checkConnection(prompt = "请用一句话说明 BIM 数字化交付为什么必须服务后续运营。") {
      const response = await completeText({
        purpose: "llm_health_check",
        system: "你是卓羽智能内容项目 Agent 的 LLM 健康检查助手。请直接返回一小段自然语言，不要使用 Markdown 列表。",
        prompt,
        temperature: 0.2,
        mockText: "当前未配置远程 LLM，系统仍可退回 mock 模式完成本地链路验证。"
      });

      return {
        ok: Boolean(isConfigured && response.trace.provider !== "mock"),
        configured: isConfigured,
        response_text: response.text,
        trace: response.trace
      };
    }
  };
}
