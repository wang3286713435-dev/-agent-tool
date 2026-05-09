import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pluginRoot = path.resolve(__dirname, "..");

const client = new Client({
  name: "local-smoke-test",
  version: "0.1.0"
});

const transport = new StdioClientTransport({
  command: "node",
  args: ["./scripts/mcp-server.mjs"],
  cwd: pluginRoot,
  env: {
    ...process.env,
    BIM_AGENT_AUTO_START: "false"
  },
  stderr: "pipe"
});

let stderrText = "";
transport.stderr?.on("data", (chunk) => {
  stderrText += chunk.toString("utf8");
});

try {
  await client.connect(transport);

  const { tools } = await client.listTools();
  const toolNames = tools.map((tool) => tool.name);
  assert.ok(toolNames.includes("bim_agent_status"));
  assert.ok(toolNames.includes("bim_agent_generate_article"));

  const { resources } = await client.listResources();
  const resourceUris = resources.map((resource) => resource.uri);
  assert.ok(resourceUris.includes("bim-agent://docs/master-agent-operating-prompt"));

  const statusCall = await client.callTool({
    name: "bim_agent_status",
    arguments: {}
  });
  const statusText = statusCall.content?.[0]?.text || "";
  assert.match(statusText, /BIM Content Agent status|Failed to read BIM agent status|did not become ready|ECONNREFUSED|base_url/i);
} catch (error) {
  if (stderrText) {
    error.message += `\n\nMCP stderr:\n${stderrText}`;
  }
  throw error;
} finally {
  await client.close().catch(() => {});
}
