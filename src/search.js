import { BUSINESS_TAGS } from "./constants.js";
import { containsAny, makeId, nowIso, scoreByTerms, sentenceLimit, uniqueBy } from "./utils.js";

const MOCK_ARTICLES = [
  {
    title: "BIM数字化交付从资料归档走向可运营数字资产",
    url: "https://example.com/bim-digital-delivery-assets",
    source: "MVP模拟源",
    published_at: "2026-05-01",
    summary: "行业正在把 BIM 模型、工程资料、设备台账和运维记录统一到可治理的数据资产底座中。",
    raw_snapshot: "BIM数字化交付不再只是竣工资料归档，而是面向运营阶段形成构件、空间、设备、资料可追溯的数字资产。"
  },
  {
    title: "智慧建筑运营平台强调 BIM、AIoT 与工单闭环协同",
    url: "https://example.com/smart-building-bim-aiot-ops",
    source: "MVP模拟源",
    published_at: "2026-05-02",
    summary: "BIM 与 AIoT 数据接入正在从展示大屏转向告警、巡检、工单和运营决策闭环。",
    raw_snapshot: "智慧建筑平台的价值在于现场感知接入、BIM空间定位、AI预警和工单处置形成可追踪闭环。"
  },
  {
    title: "BIM/GIS融合成为园区和超高层建筑空间底座建设重点",
    url: "https://example.com/bim-gis-campus-foundation",
    source: "MVP模拟源",
    published_at: "2026-05-03",
    summary: "大型建筑和园区项目开始关注 BIM/GIS 坐标统一、模型轻量化和空间索引能力。",
    raw_snapshot: "BIM/GIS融合可以支撑园区、地下空间、建筑内部空间和设备点位的一体化可视化管理。"
  },
  {
    title: "建筑行业AI应用需要可信工程语料和构件级上下文",
    url: "https://example.com/building-ai-knowledge-base",
    source: "MVP模拟源",
    published_at: "2026-05-04",
    summary: "建筑AI智能体需要把图纸、模型属性、验收资料、运维手册和现场记录组织成高质量知识库。",
    raw_snapshot: "没有可信的建筑语料和空间上下文，AI难以回答构件、设备、资料和责任链路相关的问题。"
  }
];

function normalizeFirecrawlResult(item) {
  return {
    title: item.title || item.metadata?.title || item.url,
    url: item.url || item.sourceURL,
    source: item.source || new URL(item.url || item.sourceURL).hostname,
    published_at: item.publishedDate || item.metadata?.publishedTime || null,
    summary: item.description || item.metadata?.description || sentenceLimit(item.markdown, 220),
    raw_snapshot: item.markdown || item.description || ""
  };
}

async function firecrawlSearch(query, config) {
  const apiKey = process.env.FIRECRAWL_API_KEY;
  if (!apiKey) return [];

  const apiUrl = config.search_provider?.api_url || process.env.FIRECRAWL_API_URL || "https://api.firecrawl.dev";
  const response = await fetch(`${apiUrl.replace(/\/$/, "")}/v2/search`, {
    method: "POST",
    headers: {
      "authorization": `Bearer ${apiKey}`,
      "content-type": "application/json"
    },
    body: JSON.stringify({
      query,
      limit: 5,
      sources: ["web"],
      country: "CN",
      location: "China",
      timeout: 60000,
      scrapeOptions: {
        formats: ["markdown"],
        onlyMainContent: true
      }
    })
  });

  if (!response.ok) {
    throw new Error(`Firecrawl search failed: ${response.status} ${await response.text()}`);
  }

  const payload = await response.json();
  const webResults = Array.isArray(payload?.data?.web) ? payload.data.web : [];
  return webResults.map(normalizeFirecrawlResult);
}

function fallbackSearch(config) {
  return MOCK_ARTICLES.map((article) => ({
    ...article,
    url: `${article.url}?run=${encodeURIComponent(config.agent_name || "bim-agent")}`
  }));
}

export async function searchSourceArticles(config) {
  const queries = config.keywords || [];
  const exclude = config.exclude_keywords || [];
  const results = [];
  const provider = process.env.FIRECRAWL_API_KEY ? "firecrawl" : "mock";
  const errors = [];

  if (provider === "firecrawl") {
    for (const query of queries.slice(0, 4)) {
      try {
        results.push(...await firecrawlSearch(query, config));
      } catch (error) {
        errors.push({ query, message: error.message });
      }
    }
  }

  if (results.length === 0) {
    results.push(...fallbackSearch(config));
  }

  const articles = uniqueBy(results, (item) => item.url || item.title)
    .filter((item) => item.title && item.url)
    .filter((item) => !containsAny(`${item.title} ${item.summary}`, exclude))
    .map((item) => {
      const combined = `${item.title} ${item.summary} ${item.raw_snapshot}`;
      const relevance = scoreByTerms(combined, [...BUSINESS_TAGS, ...(config.keywords || [])]);
      return {
        id: makeId("source"),
        title: item.title,
        url: item.url,
        source: item.source || "unknown",
        published_at: item.published_at,
        summary: sentenceLimit(item.summary || item.raw_snapshot, 260),
        raw_snapshot: sentenceLimit(item.raw_snapshot || item.summary, 1200),
        tags: BUSINESS_TAGS.filter((tag) => containsAny(combined, [tag])),
        trust_score: item.source === "MVP模拟源" ? 0.58 : 0.74,
        relevance_score: Math.min(1, 0.25 + relevance * 0.09),
        fetched_at: nowIso(),
        provider,
        provider_errors: errors
      };
    });

  return articles;
}
