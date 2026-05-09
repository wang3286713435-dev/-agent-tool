import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { applyEnvironmentConfig } from "./config.js";
import { DEFAULT_JOBS } from "./constants.js";
import { makeId, mergeDeep, nowIso } from "./utils.js";

const CURRENT_STATE_VERSION = 4;

function sanitizeConfigForPersistence(config = {}) {
  const cloned = structuredClone(config);
  if (cloned.llm?.api_key) cloned.llm.api_key = null;
  if (cloned.llm?.fallback_api_key) cloned.llm.fallback_api_key = null;
  if (cloned.image_generation?.api_key) cloned.image_generation.api_key = null;
  if (cloned.wechat_service_account?.app_secret) cloned.wechat_service_account.app_secret = null;
  return cloned;
}

function serializeStateForDisk(state = {}) {
  return {
    ...state,
    config: sanitizeConfigForPersistence(state.config || {})
  };
}

function syncJobsWithDefaults(jobs = []) {
  const existingById = new Map((jobs || []).map((job) => [job.id, job]));
  const defaultIds = new Set(DEFAULT_JOBS.map((job) => job.id));
  const nextJobs = DEFAULT_JOBS.map((job) => ({
    ...(existingById.get(job.id) || {}),
    ...job,
    status: existingById.get(job.id)?.status || job.status,
    updated_at: existingById.get(job.id)?.updated_at || job.updated_at
  }));

  for (const job of jobs || []) {
    if (!defaultIds.has(job.id)) {
      nextJobs.push(job);
    }
  }

  return nextJobs;
}

export function createEmptyState(config = {}) {
  return {
    version: CURRENT_STATE_VERSION,
    config,
    sourceArticles: [],
    insights: [],
    topics: [],
    drafts: [],
    wechatArticles: [],
    styleProfiles: [],
    healingEvents: [],
    strategyTuningProposals: [],
    reviewRequests: [],
    reviewDecisions: [],
    publishJobs: [],
    jobs: DEFAULT_JOBS,
    agentRunLogs: [],
    auditLogs: []
  };
}

function migrateLegacyKnowledgePaths(config = {}) {
  const knowledgePaths = Array.isArray(config.knowledge_paths) ? config.knowledge_paths : [];
  let changed = false;
  const nextKnowledgePaths = knowledgePaths.map((item) => {
    const normalized = String(item || "");
    if (normalized === "../项目成果归档" || /(?:^|[\\/])项目成果归档$/.test(normalized)) {
      changed = true;
      return "./references/company-knowledge";
    }
    return item;
  });

  if (!changed) return { config, migrated: false };
  return {
    migrated: true,
    config: {
      ...config,
      knowledge_paths: nextKnowledgePaths
    }
  };
}

function migrateLoadedState(rawState = {}, initialConfig = {}) {
  const merged = {
    ...createEmptyState(initialConfig),
    ...rawState
  };
  let migrated = false;

  if ((merged.version || 0) < CURRENT_STATE_VERSION) {
    merged.version = CURRENT_STATE_VERSION;
    migrated = true;
  }

  const knowledgeMigration = migrateLegacyKnowledgePaths(merged.config || {});
  if (knowledgeMigration.migrated) {
    merged.config = knowledgeMigration.config;
    migrated = true;
  }

  return { state: merged, migrated };
}

export class JsonStore {
  constructor({ stateFile, initialConfig }) {
    this.stateFile = stateFile;
    this.initialConfig = initialConfig;
    this.state = createEmptyState(initialConfig);
    this.writeQueue = Promise.resolve();
  }

  async load() {
    try {
      const raw = await readFile(this.stateFile, "utf8");
      const parsed = JSON.parse(raw);
      const loaded = migrateLoadedState(parsed, this.initialConfig);
      this.state = loaded.state;
      this.state.config = applyEnvironmentConfig(mergeDeep(this.initialConfig, this.state.config || {}));
      this.state.jobs = syncJobsWithDefaults(this.state.jobs);
      if (loaded.migrated) {
        await this.save();
      }
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
      this.state = createEmptyState(this.initialConfig);
      await this.save();
    }
    return this.state;
  }

  async save() {
    this.writeQueue = this.writeQueue.then(async () => {
      await mkdir(path.dirname(this.stateFile), { recursive: true });
      const tmp = `${this.stateFile}.tmp`;
      const persistedState = serializeStateForDisk(this.state);
      await writeFile(tmp, `${JSON.stringify(persistedState, null, 2)}\n`, "utf8");
      await rename(tmp, this.stateFile);
    });
    return this.writeQueue;
  }

  getState() {
    return this.state;
  }

  getConfig() {
    return this.state.config;
  }

  async updateConfig(config) {
    this.state.config = config;
    await this.audit("agent_config_updated", { keys: Object.keys(config || {}) });
    await this.save();
    return this.state.config;
  }

  async replaceCollection(name, records) {
    this.state[name] = records;
    await this.save();
    return records;
  }

  async insert(name, record) {
    const item = {
      id: record.id || makeId(name.replace(/s$/, "")),
      created_at: record.created_at || nowIso(),
      updated_at: nowIso(),
      ...record
    };
    this.state[name].unshift(item);
    await this.save();
    return item;
  }

  async upsertMany(name, records, getKey) {
    const collection = this.state[name] || [];
    const byKey = new Map(collection.map((item) => [getKey(item), item]));
    for (const record of records) {
      const key = getKey(record);
      const existing = byKey.get(key);
      if (existing) {
        Object.assign(existing, record, { updated_at: nowIso() });
      } else {
        const item = {
          id: record.id || makeId(name.replace(/s$/, "")),
          created_at: record.created_at || nowIso(),
          updated_at: nowIso(),
          ...record
        };
        collection.unshift(item);
        byKey.set(key, item);
      }
    }
    this.state[name] = collection;
    await this.save();
    return collection;
  }

  findById(name, id) {
    return this.state[name]?.find((item) => item.id === id);
  }

  async updateById(name, id, patch) {
    const item = this.findById(name, id);
    if (!item) {
      const error = new Error(`${name} record not found: ${id}`);
      error.statusCode = 404;
      throw error;
    }
    Object.assign(item, patch, { updated_at: nowIso() });
    await this.save();
    return item;
  }

  async logRun(type, status, detail = {}) {
    const record = {
      id: makeId("run"),
      type,
      status,
      detail,
      created_at: nowIso()
    };
    this.state.agentRunLogs.unshift(record);
    this.state.agentRunLogs = this.state.agentRunLogs.slice(0, 200);
    await this.save();
    return record;
  }

  async audit(action, detail = {}, actor = "project_agent") {
    const record = {
      id: makeId("audit"),
      action,
      actor,
      detail,
      created_at: nowIso()
    };
    this.state.auditLogs.unshift(record);
    this.state.auditLogs = this.state.auditLogs.slice(0, 500);
    return record;
  }

  async logHealing(type, detail = {}, severity = "warning") {
    const record = {
      id: makeId("heal"),
      type,
      severity,
      detail,
      created_at: nowIso()
    };
    this.state.healingEvents.unshift(record);
    this.state.healingEvents = this.state.healingEvents.slice(0, 300);
    await this.save();
    return record;
  }
}
