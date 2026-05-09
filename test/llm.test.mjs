import test from "node:test";
import assert from "node:assert/strict";
import { createLlmRuntime } from "../src/llm.js";

test("llm runtime strips think tags from text responses", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => ({
    ok: true,
    async json() {
      return {
        choices: [
          {
            message: {
              content: "<think>internal reasoning</think>\n\n最终回答"
            }
          }
        ]
      };
    }
  });

  try {
    const runtime = createLlmRuntime({
      llm: {
        api_key: "test-key",
        base_url: "https://api.minimaxi.com/v1",
        model: "MiniMax-M2.7-highspeed",
        timeout_ms: 1000,
        temperature: 0.2
      }
    });

    const result = await runtime.completeText({
      purpose: "unit_test",
      system: "Reply briefly.",
      prompt: "Say ok.",
      mockText: "mock"
    });

    assert.equal(result.text, "最终回答");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("llm runtime parses balanced json object with surrounding chatter", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => ({
    ok: true,
    async json() {
      return {
        choices: [
          {
            message: {
              content: "这里是结果说明\n{\"title\":\"测试标题\",\"summary\":\"测试摘要\",\"tags\":[\"BIM\"]}\n以上就是结果"
            }
          }
        ]
      };
    }
  });

  try {
    const runtime = createLlmRuntime({
      llm: {
        api_key: "test-key",
        base_url: "https://api.minimaxi.com/v1",
        model: "MiniMax-M2.7-highspeed",
        timeout_ms: 1000,
        temperature: 0.2
      }
    });

    const result = await runtime.completeJson({
      purpose: "unit_test_json",
      system: "Return json only.",
      prompt: "Give me json.",
      mockObject: { title: "mock" }
    });

    assert.equal(result.object.title, "测试标题");
    assert.equal(result.object.summary, "测试摘要");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("llm runtime repairs malformed json responses before falling back", async () => {
  const originalFetch = globalThis.fetch;
  let callCount = 0;
  globalThis.fetch = async () => {
    callCount += 1;
    return {
      ok: true,
      async json() {
        if (callCount === 1) {
          return {
            choices: [
              {
                message: {
                  content: "标题：测试\n{title:\"测试标题\",summary:\"测试摘要\",tags:[\"BIM\"]}"
                }
              }
            ]
          };
        }
        return {
          choices: [
            {
              message: {
                content: "{\"title\":\"测试标题\",\"summary\":\"测试摘要\",\"tags\":[\"BIM\"]}"
              }
            }
          ]
        };
      }
    };
  };

  try {
    const runtime = createLlmRuntime({
      llm: {
        api_key: "test-key",
        base_url: "https://api.minimaxi.com/v1",
        model: "MiniMax-M2.7-highspeed",
        timeout_ms: 1000,
        temperature: 0.2
      }
    });

    const result = await runtime.completeJson({
      purpose: "unit_test_json_repair",
      system: "Return json only.",
      prompt: "Give me json.",
      mockObject: { title: "mock" }
    });

    assert.equal(result.object.title, "测试标题");
    assert.equal(result.trace.json_repaired, true);
    assert.equal(callCount, 2);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
