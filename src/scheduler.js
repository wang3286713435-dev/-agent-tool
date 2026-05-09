export function startScheduler({ store, appRoot, runSearchPipeline, runArticleGeneration, runVideoGeneration, runSeoGeneration }) {
  if (process.env.DISABLE_AGENT_SCHEDULER === "1") {
    return { stop() {} };
  }

  const timers = [];
  const runSafely = async (type, task) => {
    const job = store.getState().jobs.find((item) => item.type === type);
    if (job?.status === "paused") return;
    try {
      await task();
    } catch (error) {
      await store.logRun(type, "failed", { message: error.message });
    }
  };

  // MVP scheduler uses long intervals instead of cron parsing. Production can replace this with a cron worker.
  timers.push(setInterval(() => {
    runSafely("scheduled_search", () => runSearchPipeline(store, appRoot));
  }, 24 * 60 * 60 * 1000));

  timers.push(setInterval(async () => {
    await runSafely("scheduled_generation", async () => {
      const state = store.getState();
      if (!state.topics.length) await runSearchPipeline(store, appRoot);
      const article = await runArticleGeneration(store, appRoot);
      const config = store.getConfig();
      if (config.content_workflow?.video_multimodal_enabled) {
        await runVideoGeneration(store, appRoot, { topic_id: article.topic_id, article_draft_id: article.id });
      }
      if (config.content_workflow?.seo_enabled) {
        await runSeoGeneration(store, appRoot, { topic_id: article.topic_id });
      }
    });
  }, 7 * 24 * 60 * 60 * 1000));

  return {
    stop() {
      for (const timer of timers) clearInterval(timer);
    }
  };
}
