import { resolveKnowledgePaths } from "./config.js";
import { loadKnowledgeProfile } from "./knowledge.js";
import { searchSourceArticles } from "./search.js";
import { buildInsights, buildTopicCandidates } from "./insights.js";
import { generateSeoPageDraft, generateVideoDraft, generateWechatArticleDraft } from "./content.js";
import { buildStyleProfile } from "./style-profile.js";
import { createLlmRuntime } from "./llm.js";
import { syncStrategyTuning } from "./tuning.js";

export async function refreshStyleProfile(store, config, knowledge) {
  const styleProfile = buildStyleProfile(store.getState(), config, knowledge);
  await store.upsertMany("styleProfiles", [styleProfile], (item) => item.version);
  await syncStrategyTuning(store, styleProfile);
  return styleProfile;
}

export async function runSearchPipeline(store, appRoot) {
  const config = store.getConfig();
  const knowledge = await loadKnowledgeProfile(config, resolveKnowledgePaths(config, appRoot));
  const styleProfile = await refreshStyleProfile(store, config, knowledge);
  const llmRuntime = createLlmRuntime(config);
  const articles = await searchSourceArticles(config);
  await store.upsertMany("sourceArticles", articles, (item) => item.url);
  if (articles.some((item) => item.provider === "mock")) {
    await store.logHealing("search_provider_fallback", {
      provider: config.search_provider?.provider || "mock",
      reason: "Search provider unavailable or returned no results."
    });
  }

  const insights = await buildInsights(articles, config, knowledge, styleProfile, llmRuntime, store);
  await store.upsertMany("insights", insights, (item) => item.source_url);

  const allInsights = store.getState().insights;
  const topics = await buildTopicCandidates(allInsights, config, styleProfile, llmRuntime, store);
  await store.replaceCollection("topics", topics);
  await store.logRun("search", "success", {
    article_count: articles.length,
    insight_count: insights.length,
    topic_count: topics.length,
    knowledge_documents: knowledge.document_count,
    style_profile_version: styleProfile.version
  });

  return {
    articles,
    insights,
    topics,
    knowledge_profile: knowledge,
    style_profile: styleProfile
  };
}

export async function runArticleGeneration(store, appRoot, options = {}) {
  const config = store.getConfig();
  const knowledge = await loadKnowledgeProfile(config, resolveKnowledgePaths(config, appRoot));
  const styleProfile = await refreshStyleProfile(store, config, knowledge);
  const llmRuntime = createLlmRuntime(config);
  const draft = await generateWechatArticleDraft(store.getState(), config, knowledge, styleProfile, llmRuntime, store, options);
  store.getState().drafts.unshift(draft);
  await store.audit("draft_generated", { draft_id: draft.id, content_type: draft.content_type });
  await store.logRun("generate_article", "success", {
    draft_id: draft.id,
    style_profile_version: styleProfile.version,
    llm_model: draft.llm_trace?.model || null
  });
  await store.save();
  return draft;
}

export async function runVideoGeneration(store, appRoot, options = {}) {
  const config = store.getConfig();
  const knowledge = await loadKnowledgeProfile(config, resolveKnowledgePaths(config, appRoot));
  const draft = await generateVideoDraft(store.getState(), config, knowledge, options);
  store.getState().drafts.unshift(draft);
  await store.audit("draft_generated", { draft_id: draft.id, content_type: draft.content_type });
  await store.logRun("generate_video", "success", { draft_id: draft.id, render_result: draft.render_result });
  await store.save();
  return draft;
}

export async function runSeoGeneration(store, appRoot, options = {}) {
  const config = store.getConfig();
  const knowledge = await loadKnowledgeProfile(config, resolveKnowledgePaths(config, appRoot));
  const draft = generateSeoPageDraft(store.getState(), config, knowledge, options);
  store.getState().drafts.unshift(draft);
  await store.audit("draft_generated", { draft_id: draft.id, content_type: draft.content_type });
  await store.logRun("generate_seo_page", "success", { draft_id: draft.id });
  await store.save();
  return draft;
}
