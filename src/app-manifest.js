import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { APP_ROOT } from "./config.js";

export const APP_MANIFEST_FILENAME = "agent-app.manifest.json";

function insideAppRoot(appRoot, targetPath) {
  const relative = path.relative(appRoot, targetPath);
  return relative === "" || (!relative.startsWith("..") && !path.isAbsolute(relative));
}

async function pathInfo(targetPath) {
  try {
    const info = await stat(targetPath);
    return {
      exists: true,
      type: info.isDirectory() ? "directory" : info.isFile() ? "file" : "other"
    };
  } catch {
    return {
      exists: false,
      type: "missing"
    };
  }
}

export async function loadAgentAppManifest(appRoot = APP_ROOT) {
  const manifestPath = path.join(appRoot, APP_MANIFEST_FILENAME);
  const raw = await readFile(manifestPath, "utf8");
  return JSON.parse(raw);
}

export async function summarizeKnowledgePaths(knowledgePaths = [], appRoot = APP_ROOT) {
  const summary = [];
  for (const item of knowledgePaths) {
    const resolved = path.isAbsolute(item) ? item : path.resolve(appRoot, item);
    const info = await pathInfo(resolved);
    summary.push({
      configured_path: item,
      resolved_path: resolved,
      location: insideAppRoot(appRoot, resolved) ? "internal" : "external",
      exists: info.exists,
      type: info.type
    });
  }
  return summary;
}

export async function buildAgentAppManifestView({ appRoot = APP_ROOT, config = null } = {}) {
  const manifest = await loadAgentAppManifest(appRoot);
  const knowledgePaths = config?.knowledge_paths || manifest.knowledge?.embedded_paths || [];
  const knowledgeSummary = await summarizeKnowledgePaths(knowledgePaths, appRoot);

  return {
    ...manifest,
    manifest_path: path.join(appRoot, APP_MANIFEST_FILENAME),
    integration_interface: {
      ...manifest.integration_interface,
      absolute_path: path.join(appRoot, manifest.integration_interface.path),
      handoff_absolute_path: path.join(appRoot, manifest.integration_interface.handoff_path),
      api_doc_absolute_path: path.join(appRoot, manifest.integration_interface.api_doc_path)
    },
    knowledge_summary: knowledgeSummary
  };
}

export async function buildAgentUpgradeStatus({ appRoot = APP_ROOT, config = null } = {}) {
  const manifestView = await buildAgentAppManifestView({ appRoot, config });
  const externalKnowledge = manifestView.knowledge_summary.filter((item) => item.location === "external");
  const missingKnowledge = manifestView.knowledge_summary.filter((item) => !item.exists);
  const warnings = [];

  if (externalKnowledge.length > 0) {
    warnings.push("当前知识源仍包含应用外部路径，迁移时可能丢失公司知识。");
  }
  if (missingKnowledge.length > 0) {
    warnings.push("存在缺失的知识源路径，迁移前应先补齐或重新同步。");
  }

  return {
    app_id: manifestView.app_id,
    current_version: manifestView.release_version,
    integration_interface: manifestView.integration_interface,
    portable_ready: externalKnowledge.length === 0 && missingKnowledge.length === 0,
    external_knowledge_paths: externalKnowledge,
    missing_knowledge_paths: missingKnowledge,
    mutable_paths: manifestView.mutable_paths,
    self_upgrade: manifestView.self_upgrade,
    warnings
  };
}
