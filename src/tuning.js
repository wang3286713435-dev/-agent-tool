import { TUNING_STATUS } from "./constants.js";
import { capturePatchValues, hashText, makeId, mergeDeep, nowIso } from "./utils.js";

function createProposal({ title, type, risk_level, patch, evidence, auto_apply_eligible }) {
  return {
    id: makeId("tune"),
    signature: hashText(JSON.stringify({ type, patch })),
    title,
    type,
    risk_level,
    patch,
    evidence,
    auto_apply_eligible,
    status: TUNING_STATUS.PENDING,
    created_at: nowIso(),
    updated_at: nowIso(),
    applied_at: null,
    rolled_back_at: null,
    actor: null,
    rollback_patch: null
  };
}

export function buildStrategyTuningProposals(state, config, styleProfile) {
  if (!styleProfile) return [];

  const proposals = [];
  const preferredTitlePattern = styleProfile.prompt_hints?.preferred_title_pattern;
  if (preferredTitlePattern && preferredTitlePattern !== config.prompt_policy?.preferred_title_pattern) {
    proposals.push(createProposal({
      title: "同步服务号标题句式偏好",
      type: "prompt_policy.preferred_title_pattern",
      risk_level: "low",
      auto_apply_eligible: true,
      patch: {
        prompt_policy: {
          preferred_title_pattern: preferredTitlePattern
        }
      },
      evidence: {
        source: "style_profile",
        history_articles: styleProfile.source_counts?.history_articles || 0,
        title_patterns: styleProfile.title_patterns || []
      }
    }));
  }

  const publishTimeHint = styleProfile.publish_time_hint;
  if (publishTimeHint && publishTimeHint !== config.schedule?.preferred_publish_time) {
    proposals.push(createProposal({
      title: "同步历史文章发布时间偏好",
      type: "schedule.preferred_publish_time",
      risk_level: "low",
      auto_apply_eligible: true,
      patch: {
        schedule: {
          preferred_publish_time: publishTimeHint
        }
      },
      evidence: {
        source: "wechat_history_articles",
        publish_time_hint: publishTimeHint
      }
    }));
  }

  return proposals;
}

export async function syncStrategyTuning(store, styleProfile) {
  const config = store.getConfig();
  const proposals = buildStrategyTuningProposals(store.getState(), config, styleProfile);
  if (proposals.length === 0) return [];

  const existingSignatures = new Set((store.getState().strategyTuningProposals || []).map((item) => item.signature));
  const inserted = [];

  for (const proposal of proposals) {
    if (existingSignatures.has(proposal.signature)) continue;
    store.getState().strategyTuningProposals.unshift(proposal);
    inserted.push(proposal);
  }

  if (inserted.length === 0) {
    await store.save();
    return [];
  }

  if (config.tuning_policy?.auto_apply_low_risk !== false || config.automation_policy?.low_risk_auto_tuning_enabled) {
    for (const proposal of inserted) {
      if (proposal.risk_level === "low" && proposal.auto_apply_eligible) {
        await applyStrategyTuningProposal(store, proposal.id, "project_agent");
      }
    }
  } else {
    await store.save();
  }

  return inserted;
}

export async function applyStrategyTuningProposal(store, proposalId, actor = "master_agent") {
  const proposal = store.findById("strategyTuningProposals", proposalId);
  if (!proposal) {
    const error = new Error(`strategy tuning proposal not found: ${proposalId}`);
    error.statusCode = 404;
    throw error;
  }

  if (proposal.status === TUNING_STATUS.APPLIED) return proposal;

  const currentConfig = store.getConfig();
  proposal.rollback_patch = capturePatchValues(currentConfig, proposal.patch);
  proposal.status = TUNING_STATUS.APPLIED;
  proposal.actor = actor;
  proposal.applied_at = nowIso();
  proposal.updated_at = nowIso();
  store.getState().config = mergeDeep(currentConfig, proposal.patch);
  await store.audit("strategy_tuning_applied", { proposal_id: proposal.id, type: proposal.type }, actor);
  await store.save();
  return proposal;
}

export async function rollbackStrategyTuningProposal(store, proposalId, actor = "master_agent") {
  const proposal = store.findById("strategyTuningProposals", proposalId);
  if (!proposal) {
    const error = new Error(`strategy tuning proposal not found: ${proposalId}`);
    error.statusCode = 404;
    throw error;
  }

  if (proposal.status !== TUNING_STATUS.APPLIED || !proposal.rollback_patch) return proposal;

  store.getState().config = mergeDeep(store.getConfig(), proposal.rollback_patch);
  proposal.status = TUNING_STATUS.ROLLED_BACK;
  proposal.actor = actor;
  proposal.rolled_back_at = nowIso();
  proposal.updated_at = nowIso();
  await store.audit("strategy_tuning_rolled_back", { proposal_id: proposal.id, type: proposal.type }, actor);
  await store.save();
  return proposal;
}
