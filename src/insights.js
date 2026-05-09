import { BUSINESS_TAGS, CONTENT_TYPES } from "./constants.js";
import { clamp, containsAny, makeId, nowIso, scoreByTerms, sentenceLimit, uniqueBy } from "./utils.js";

function riskLevelFor(article, config) {
  const text = `${article.title} ${article.summary} ${article.raw_snapshot}`;
  const terms = config.automation_policy?.high_risk_terms || [];
  if (containsAny(text, terms)) return "high";
  if (containsAny(text, ["趋势", "市场", "预测", "发展"])) return "medium";
  return "low";
}

function createBaseInsight(article, config, knowledgeProfile) {
  const text = `${article.title} ${article.summary} ${article.raw_snapshot}`;
  const matchedTags = BUSINESS_TAGS.filter((tag) => containsAny(text, [tag]));
  const companyMatches = (knowledgeProfile.capabilities || []).filter((tag) => matchedTags.includes(tag));
  const relevance = clamp(
    (article.relevance_score || 0.2) + scoreByTerms(text, knowledgeProfile.capabilities || []) * 0.08,
    0,
    1
  );

  return {
    id: makeId("insight"),
    source_article_id: article.id,
    title: article.title,
    source_url: article.url,
    tags: matchedTags.length ? matchedTags : ["BIM", "数字化交付"],
    company_relevance: companyMatches.length
      ? `可结合卓羽智能的${companyMatches.slice(0, 4).join("、")}能力进行解读。`
      : "可结合卓羽智能的建筑空间数字运营、BIM数据底座和运营闭环能力进行解读。",
    trend_summary: sentenceLimit(article.summary || article.raw_snapshot, 180),
    risk_level: riskLevelFor(article, config),
    confidence: clamp(0.55 + relevance * 0.35 + (article.trust_score || 0.5) * 0.1, 0, 1),
    recommended_content_types: [
      CONTENT_TYPES.WECHAT_ARTICLE,
      CONTENT_TYPES.CHANNELS_VIDEO,
      CONTENT_TYPES.SEO_PAGE
    ],
    created_at: nowIso()
  };
}

export async function buildInsights(articles, config, knowledgeProfile, styleProfile, llmRuntime, store) {
  const results = [];
  for (const article of articles) {
    const base = createBaseInsight(article, config, knowledgeProfile);
    const text = `${article.title} ${article.summary} ${article.raw_snapshot}`;
    const llm = await llmRuntime.completeJson({
      purpose: "insight_analysis",
      system: "你是建筑行业内容策略分析助手。请根据文章内容，判断其趋势意义、与卓羽智能业务的关联，以及适合的内容切入角度。不要输出思维链，不要输出<think>标签。",
      prompt: [
        `公司定位：${styleProfile?.positioning || knowledgeProfile.positioning}`,
        `业务词：${(styleProfile?.business_terms || knowledgeProfile.capabilities || []).join("、")}`,
        `标题：${article.title}`,
        `摘要：${article.summary}`,
        `原文快照：${sentenceLimit(article.raw_snapshot, 500)}`
      ].join("\n"),
      mockObject: () => ({
        trend_summary: base.trend_summary,
        company_relevance: base.company_relevance,
        recommended_tags: base.tags,
        confidence_delta: 0
      }),
      onFallback: async (detail) => store?.logHealing?.("insight_llm_fallback", { article_id: article.id, ...detail })
    });

    results.push({
      ...base,
      tags: Array.isArray(llm.object.recommended_tags) && llm.object.recommended_tags.length
        ? llm.object.recommended_tags
        : base.tags,
      trend_summary: sentenceLimit(llm.object.trend_summary || base.trend_summary, 180),
      company_relevance: llm.object.company_relevance || base.company_relevance,
      confidence: clamp(base.confidence + Number(llm.object.confidence_delta || 0), 0, 1),
      llm_trace: llm.trace
    });
  }
  return results;
}

export async function buildTopicCandidates(insights, config, styleProfile, llmRuntime, store) {
  const candidates = insights.map((insight) => {
    const primaryTag = insight.tags[0] || "BIM";
    const score = clamp(
      insight.confidence * 0.52 +
      (insight.risk_level === "low" ? 0.24 : insight.risk_level === "medium" ? 0.14 : 0.04) +
      Math.min(0.2, insight.tags.length * 0.04),
      0,
      1
    );

    return {
      id: makeId("topic"),
      title: `${primaryTag}趋势解读：${insight.title.replace(/[：:｜|].*$/, "")}`,
      core_angle: "从行业资讯切入，解释其对业主、施工、运维和数字化交付的实际影响，再落到卓羽智能的可交付能力。",
      insight_ids: [insight.id],
      source_links: [insight.source_url],
      recommended_channels: insight.recommended_content_types,
      company_relevance: insight.company_relevance,
      risk_level: insight.risk_level,
      score,
      status: "candidate",
      created_at: nowIso()
    };
  });

  const ranked = uniqueBy(candidates.sort((a, b) => b.score - a.score), (item) => item.title).slice(0, 5);
  const llm = await llmRuntime.completeJson({
    purpose: "topic_selection",
    system: "你是建筑行业公众号选题编辑。请为候选选题补充更聚焦的核心角度和排序建议。不要输出思维链，不要输出<think>标签。",
    prompt: JSON.stringify({
      style_profile: {
        positioning: styleProfile?.positioning,
        preferred_title_pattern: styleProfile?.prompt_hints?.preferred_title_pattern
      },
      candidates: ranked.map((item, index) => ({
        index,
        title: item.title,
        company_relevance: item.company_relevance,
        risk_level: item.risk_level
      }))
    }, null, 2),
    mockObject: () => ({
      candidates: ranked.map((item, index) => ({
        index,
        core_angle: item.core_angle,
        title: item.title
      }))
    }),
    onFallback: async (detail) => store?.logHealing?.("topic_llm_fallback", detail)
  });

  const byIndex = new Map((llm.object.candidates || []).map((item) => [item.index, item]));
  return ranked.map((item, index) => ({
    ...item,
    title: byIndex.get(index)?.title || item.title,
    core_angle: byIndex.get(index)?.core_angle || item.core_angle,
    llm_trace: llm.trace
  }));
}
