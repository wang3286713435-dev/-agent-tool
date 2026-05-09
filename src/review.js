import { DRAFT_STATUS, REVIEW_DECISIONS } from "./constants.js";
import { makeId, nowIso, sentenceLimit } from "./utils.js";

function recommendationFor(draft) {
  if (draft.risk_level === "high") return REVIEW_DECISIONS.REVISE;
  if (draft.risk_level === "medium") return REVIEW_DECISIONS.REVISE;
  return REVIEW_DECISIONS.APPROVE;
}

function riskAssessmentFor(draft) {
  if (draft.risk_level === "high") {
    return "高风险：可能涉及政策、标准、客户案例、公司承诺或敏感表达，必须由主 Agent/人工复核。";
  }
  if (draft.risk_level === "medium") {
    return "中风险：属于趋势判断或行业解读，建议主 Agent 检查措辞、来源和公司业务关联。";
  }
  return "低风险：内容为常规行业解读，仍需先审后发。";
}

export function createReviewRequest(draft) {
  return {
    id: makeId("review"),
    draft_id: draft.id,
    content_type: draft.content_type,
    summary: sentenceLimit(draft.content?.summary || draft.content?.meta_description || draft.title, 180),
    source_links: draft.source_links || draft.content?.source_links || [],
    company_relevance: draft.content?.body
      ? "内容已结合卓羽智能的BIM、AIoT、数字化交付、数据治理和运营闭环能力。"
      : "内容已围绕卓羽智能业务标签生成。",
    risk_assessment: riskAssessmentFor(draft),
    risk_level: draft.risk_level || "medium",
    agent_recommendation: recommendationFor(draft),
    self_check: draft.self_check || null,
    llm_trace: draft.llm_trace || null,
    questions_for_master_agent: [
      "是否认可该选题与公司业务的结合角度？",
      "是否需要弱化政策、趋势或承诺类表述？",
      "是否允许进入发布排期或需要继续修订？"
    ],
    proposed_publish_time: "Wednesday 10:00 Asia/Shanghai",
    status: "open",
    created_at: nowIso(),
    updated_at: nowIso()
  };
}

export function createReviewDecision(draft, payload = {}) {
  const decision = payload.decision || REVIEW_DECISIONS.APPROVE;
  return {
    id: makeId("decision"),
    draft_id: draft.id,
    decision,
    comments: payload.comments || "",
    required_changes: payload.required_changes || [],
    risk_level: payload.risk_level || draft.risk_level || "medium",
    publish_time: payload.publish_time || null,
    automation_policy_update: payload.automation_policy_update || null,
    created_at: nowIso()
  };
}

export function statusAfterDecision(decision) {
  if (decision === REVIEW_DECISIONS.APPROVE || decision === REVIEW_DECISIONS.AUTO_PUBLISH_ALLOWED) {
    return DRAFT_STATUS.APPROVED;
  }
  if (decision === REVIEW_DECISIONS.REJECT) return DRAFT_STATUS.REJECTED;
  return DRAFT_STATUS.DRAFT;
}
