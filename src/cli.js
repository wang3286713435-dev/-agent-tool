#!/usr/bin/env node
import { apiRequest } from "./client.js";
import { APP_ROOT } from "./config.js";
import { createPortableAgentBundle } from "./packaging.js";

const DEFAULT_BASE_URL = process.env.AGENT_BASE_URL || `http://127.0.0.1:${process.env.AGENT_PORT || 4017}`;

function parseArgs(argv) {
  const positionals = [];
  const flags = {};
  for (let index = 0; index < argv.length; index += 1) {
    const item = argv[index];
    if (!item.startsWith("--")) {
      positionals.push(item);
      continue;
    }
    const key = item.slice(2);
    const next = argv[index + 1];
    if (!next || next.startsWith("--")) {
      flags[key] = true;
    } else {
      flags[key] = next;
      index += 1;
    }
  }
  return { positionals, flags };
}

function printOutput(payload, asJson) {
  if (asJson) {
    console.log(JSON.stringify(payload, null, 2));
    return;
  }
  console.log(JSON.stringify(payload, null, 2));
}

function usage() {
  return `Usage:
  agent status [--base-url URL] [--json]
  agent app manifest [--base-url URL] [--json]
  agent package create [--output DIR] [--with-data false] [--with-exports true] [--json]
  agent llm check [--prompt TEXT] [--json]
  agent wechat check [--json]
  agent wechat upload-thumb <file-path> [--set-default false] [--json]
  agent import-wechat-history [--publish-url URL] [--article-limit N] [--hydrate-limit N] [--json]
  agent search [--json]
  agent generate-article [--topic-id ID] [--json]
  agent list drafts|topics|sources|wechat-articles|publish-jobs|tuning [--json]
  agent review request|approve|reject|revise <draft-id> [--comments TEXT] [--instruction TEXT] [--json]
  agent template generate <draft-id> [--json]
  agent publish create <draft-id> [--json]
  agent publish retry <job-id> [--json]
  agent upgrade status [--base-url URL] [--json]
  agent upgrade check <package-path> [--base-url URL] [--json]
  agent upgrade apply <package-path> [--base-url URL] [--json]
  agent tuning list [--json]
  agent tuning apply|rollback <proposal-id> [--json]`;
}

async function main() {
  const { positionals, flags } = parseArgs(process.argv.slice(2));
  const baseUrl = flags["base-url"] || DEFAULT_BASE_URL;
  const asJson = Boolean(flags.json);
  const [group, subcommand, target] = positionals;

  if (!group || group === "help" || group === "--help") {
    console.log(usage());
    process.exit(0);
  }

  let payload;

  if (group === "status") {
    payload = await apiRequest(baseUrl, "GET", "/agent/status");
    return printOutput(payload, asJson);
  }

  if (group === "app" && subcommand === "manifest") {
    payload = await apiRequest(baseUrl, "GET", "/agent/app-manifest");
    return printOutput(payload, asJson);
  }

  if (group === "package" && subcommand === "create") {
    payload = await createPortableAgentBundle({
      appRoot: APP_ROOT,
      outputDir: flags.output,
      withData: flags["with-data"] === undefined ? undefined : flags["with-data"] !== "false",
      withExports: flags["with-exports"] === undefined ? undefined : flags["with-exports"] !== "false"
    });
    return printOutput({ package_bundle: payload }, asJson);
  }

  if (group === "llm" && subcommand === "check") {
    payload = await apiRequest(baseUrl, "POST", "/agent/llm/check", {
      prompt: flags.prompt
    });
    return printOutput(payload, asJson);
  }

  if (group === "wechat" && subcommand === "check") {
    payload = await apiRequest(baseUrl, "POST", "/agent/wechat/check", {});
    return printOutput(payload, asJson);
  }

  if (group === "import-wechat-history") {
    payload = await apiRequest(baseUrl, "POST", "/runs/import-wechat-history", {
      publishUrl: flags["publish-url"],
      articleLimit: flags["article-limit"] ? Number(flags["article-limit"]) : undefined,
      hydrateLimit: flags["hydrate-limit"] ? Number(flags["hydrate-limit"]) : undefined
    });
    return printOutput(payload, asJson);
  }

  if (group === "wechat" && subcommand === "upload-thumb") {
    if (!target) throw new Error("Missing image file path.");
    payload = await apiRequest(baseUrl, "POST", "/wechat/upload-thumb", {
      file_path: target,
      set_as_default: flags["set-default"] === undefined ? true : flags["set-default"] !== "false"
    });
    return printOutput(payload, asJson);
  }

  if (group === "search") {
    payload = await apiRequest(baseUrl, "POST", "/runs/search", {});
    return printOutput(payload, asJson);
  }

  if (group === "generate-article") {
    payload = await apiRequest(baseUrl, "POST", "/runs/generate-article", {
      topic_id: flags["topic-id"]
    });
    return printOutput(payload, asJson);
  }

  if (group === "list") {
    const routeMap = {
      drafts: "/drafts",
      topics: "/topics",
      sources: "/sources",
      "wechat-articles": "/wechat-articles",
      "publish-jobs": "/publish-jobs",
      tuning: "/tuning/proposals"
    };
    const route = routeMap[subcommand];
    if (!route) throw new Error(`Unknown list target: ${subcommand}`);
    payload = await apiRequest(baseUrl, "GET", route);
    return printOutput(payload, asJson);
  }

  if (group === "review") {
    if (!target) throw new Error("Missing draft id.");
    if (subcommand === "request") {
      payload = await apiRequest(baseUrl, "POST", `/drafts/${encodeURIComponent(target)}/review-request`, {});
      return printOutput(payload, asJson);
    }
    if (subcommand === "approve") {
      payload = await apiRequest(baseUrl, "POST", `/drafts/${encodeURIComponent(target)}/approve`, {
        actor: "master_agent",
        comments: flags.comments || ""
      });
      return printOutput(payload, asJson);
    }
    if (subcommand === "reject") {
      payload = await apiRequest(baseUrl, "POST", `/drafts/${encodeURIComponent(target)}/reject`, {
        actor: "master_agent",
        comments: flags.comments || ""
      });
      return printOutput(payload, asJson);
    }
    if (subcommand === "revise") {
      payload = await apiRequest(baseUrl, "POST", `/drafts/${encodeURIComponent(target)}/revise`, {
        actor: "master_agent",
        instruction: flags.instruction || flags.comments || ""
      });
      return printOutput(payload, asJson);
    }
    throw new Error(`Unknown review command: ${subcommand}`);
  }

  if (group === "template" && subcommand === "generate") {
    if (!target) throw new Error("Missing draft id.");
    payload = await apiRequest(baseUrl, "POST", `/drafts/${encodeURIComponent(target)}/template`, {});
    return printOutput(payload, asJson);
  }

  if (group === "publish") {
    if (!target) throw new Error(`Missing ${subcommand === "retry" ? "publish job id" : "draft id"}.`);
    if (subcommand === "create") {
      payload = await apiRequest(baseUrl, "POST", `/drafts/${encodeURIComponent(target)}/publish`, {});
      return printOutput(payload, asJson);
    }
    if (subcommand === "retry") {
      payload = await apiRequest(baseUrl, "POST", `/publish-jobs/${encodeURIComponent(target)}/retry`, {});
      return printOutput(payload, asJson);
    }
    throw new Error(`Unknown publish command: ${subcommand}`);
  }

  if (group === "tuning") {
    if (subcommand === "list") {
      payload = await apiRequest(baseUrl, "GET", "/tuning/proposals");
      return printOutput(payload, asJson);
    }
    if (!target) throw new Error("Missing tuning proposal id.");
    if (subcommand === "apply" || subcommand === "rollback") {
      payload = await apiRequest(baseUrl, "POST", `/tuning/${encodeURIComponent(target)}/${subcommand}`, {
        actor: "master_agent"
      });
      return printOutput(payload, asJson);
    }
    throw new Error(`Unknown tuning command: ${subcommand}`);
  }

  if (group === "upgrade") {
    if (subcommand === "status") {
      payload = await apiRequest(baseUrl, "GET", "/agent/upgrade/status");
      return printOutput(payload, asJson);
    }
    if (!target) throw new Error("Missing upgrade package path.");
    if (subcommand === "check") {
      payload = await apiRequest(baseUrl, "POST", "/agent/upgrade/check", {
        package_path: target
      });
      return printOutput(payload, asJson);
    }
    if (subcommand === "apply") {
      payload = await apiRequest(baseUrl, "POST", "/agent/upgrade/apply", {
        package_path: target,
        actor: "master_agent"
      });
      return printOutput(payload, asJson);
    }
    throw new Error(`Unknown upgrade command: ${subcommand}`);
  }

  throw new Error(`Unknown command: ${group}`);
}

main().catch((error) => {
  if (error.payload) {
    console.error(JSON.stringify(error.payload, null, 2));
  } else {
    console.error(error.message);
  }
  process.exit(1);
});
