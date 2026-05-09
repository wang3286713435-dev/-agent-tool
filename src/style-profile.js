import { BUSINESS_TAGS } from "./constants.js";
import { containsAny, formatShanghaiTime, makeId, nowIso, sentenceLimit } from "./utils.js";

function detectTitlePatterns(titles = []) {
  const checks = [
    { key: "from_to", label: "从X到Y", test: (title) => /^从.+到.+/.test(title) },
    { key: "one_article_read", label: "一文读懂", test: (title) => /一文读懂/.test(title) },
    { key: "one_article_explain", label: "一文详解", test: (title) => /一文详解/.test(title) },
    { key: "how_to", label: "如何", test: (title) => /^如何|：如何/.test(title) },
    { key: "observation", label: "行业观察", test: (title) => /行业观察/.test(title) }
  ];

  return checks
    .map((item) => ({
      ...item,
      count: titles.filter((title) => item.test(String(title || ""))).length
    }))
    .filter((item) => item.count > 0)
    .sort((a, b) => b.count - a.count)
    .slice(0, 3)
    .map(({ key, label, count }) => ({ key, label, count }));
}

function detectSectionStyle(texts = []) {
  const numberedHeadings = texts.reduce((count, text) => {
    const matches = String(text || "").match(/\n?[一二三四五六七八九十]+、/g);
    return count + (matches?.length || 0);
  }, 0);
  const averageSections = texts.length ? Number((numberedHeadings / texts.length).toFixed(1)) : 0;
  return {
    heading_style: averageSections >= 3 ? "numbered_sections" : "mixed_sections",
    average_sections: averageSections
  };
}

function detectPublishTimeHint(articles = []) {
  const counts = new Map();
  for (const article of articles) {
    const key = formatShanghaiTime(article.published_at);
    if (!key) continue;
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  return sorted[0]?.[0] || "Wednesday 10:00";
}

function detectCtaHint(texts = []) {
  const tail = texts.map((text) => String(text || "").slice(-180)).join("\n");
  if (containsAny(tail, ["欢迎关注", "了解更多", "联系我们"])) {
    return "克制品牌导向，结尾引导关注或咨询";
  }
  return "结尾总结业务价值，再给出轻量咨询引导";
}

export function buildStyleProfile(state, config, knowledgeProfile) {
  const historyArticles = (state.wechatArticles || []).filter((item) => item.content_text);
  const historyTexts = historyArticles.map((item) => item.content_text);
  const historyTitles = historyArticles.map((item) => item.title).filter(Boolean);
  const capabilities = knowledgeProfile.capabilities?.length
    ? knowledgeProfile.capabilities
    : config.style_policy?.business_terms || BUSINESS_TAGS;
  const titlePatterns = detectTitlePatterns(historyTitles);
  const sectionStyle = detectSectionStyle(historyTexts);
  const publishTimeHint = detectPublishTimeHint(historyArticles);

  return {
    id: makeId("style"),
    version: `style_${Date.now()}`,
    created_at: nowIso(),
    source_counts: {
      history_articles: historyArticles.length,
      knowledge_documents: knowledgeProfile.document_count || 0
    },
    positioning: config.style_policy?.positioning || knowledgeProfile.positioning,
    voice: config.style_policy?.voice || knowledgeProfile.voice,
    business_terms: capabilities,
    avoid_terms: config.style_policy?.avoid || [],
    title_patterns: titlePatterns,
    structure_hints: {
      heading_style: sectionStyle.heading_style,
      average_sections: sectionStyle.average_sections,
      paragraph_style: "长段说明 + 小标题分段 + 工程解释"
    },
    prompt_hints: {
      preferred_title_pattern: titlePatterns[0]?.label || config.prompt_policy?.preferred_title_pattern || "一文读懂",
      target_reader: config.prompt_policy?.target_reader || "业主与项目决策者",
      cta_style: config.prompt_policy?.cta_style || "克制专业"
    },
    cta_hint: detectCtaHint(historyTexts),
    publish_time_hint: publishTimeHint,
    history_reference_titles: historyTitles.slice(0, 8),
    knowledge_snippets: (knowledgeProfile.snippets || []).slice(0, 8).map((item) => sentenceLimit(item, 180)),
    template_guidance: {
      template_version: config.template_policy?.current_version || "branded_v1",
      highlight_sections: ["核心判断", "与卓羽智能业务结合", "客户启发", "结尾CTA"],
      accent_color: config.template_policy?.brand_accent || "#1d4ed8"
    }
  };
}
