import { CONTENT_TYPES, DRAFT_STATUS } from "./constants.js";
import { buildVideoScript, renderReviewVideo } from "./video.js";
import { makeId, nowIso, sentenceLimit, toSlug } from "./utils.js";

function pickTopic(state, topicId) {
  if (topicId) return state.topics.find((topic) => topic.id === topicId);
  return state.topics[0];
}

function relatedInsights(state, topic) {
  const ids = new Set(topic?.insight_ids || []);
  return state.insights.filter((insight) => ids.has(insight.id));
}

function sourceLinksFor(state, topic) {
  const insights = relatedInsights(state, topic);
  return [...new Set([...(topic?.source_links || []), ...insights.map((insight) => insight.source_url)])].filter(Boolean);
}

function getArticleLengthRange(config) {
  return {
    min_chars: Number(config.prompt_policy?.article_length_range?.min_chars || 1500),
    max_chars: Number(config.prompt_policy?.article_length_range?.max_chars || 2000)
  };
}

function countArticleCharacters(text) {
  return String(text || "")
    .replace(/```[\s\S]*?```/g, "")
    .replace(/[#>*`\-\n\r\s]/g, "")
    .length;
}

function rangeDistance(length, range) {
  if (length < range.min_chars) return range.min_chars - length;
  if (length > range.max_chars) return length - range.max_chars;
  return 0;
}

function fallbackWechatArticleContent(topic, links, insights, knowledgeProfile, styleProfile, config) {
  const sourceDigest = insights.map((insight) => ({
    title: insight.title,
    trend_summary: insight.trend_summary,
    company_relevance: insight.company_relevance,
    risk_level: insight.risk_level,
    source_url: insight.source_url
  }));
  const title = topic.title.replace(/^BIM趋势解读：/, "从资料归档到运营入口：");
  const primarySource = sourceDigest[0];
  const industryLead = primarySource?.trend_summary
    || "近期行业动态显示，BIM、资料管理与运营系统之间的连接方式正在发生变化。";
  return {
    title,
    alternative_titles: [
      "BIM数字化交付，为什么不能只停留在“交资料”？",
      "从交付成果到运营资产：BIM价值正在发生什么变化？",
      "模型、资料、设备如何真正连起来？看懂BIM交付下一步"
    ],
    summary: "BIM数字化交付正在从“交一套资料”走向“沉淀一套资产”。本文从业主、施工与运维三方视角出发，结合卓羽智能的建筑空间数字运营能力，解读模型、资料、设备与运营动作为什么必须真正连起来。",
    lead: "很多项目做了模型，也整理了资料，但一到运营阶段，依然会出现“模型看得到、资料找不到、设备定位不起来”的问题。近期围绕 BIM 数字化交付的讨论，越来越集中在同一个问题上：如何让交付成果继续服务运营，而不是在交付节点就结束。",
    body: [
      "## 一、行业变化不再只是“交资料”",
      `围绕“${primarySource?.title || topic.title}”这一类行业动态，可以看到一个更明确的变化：${industryLead} 讨论焦点正在从“竣工时交付一套模型和资料”转向“能否在运营阶段继续被查询、定位、追溯和调用”。`,
      "",
      "对业主来说，关键不只是资料有没有，而是模型、构件、设备、空间和台账能否形成统一索引；对施工和总包来说，关键是交付成果能否减少后续移交成本、返工沟通和多系统重复录入；对运维团队来说，关键则是告警、巡检、维保和整改，能不能快速落到具体楼层、具体房间和具体资产。只有把这些关系真正连起来，BIM 才会从一套阶段性成果，变成可持续使用的数字底座。",
      "",
      "## 二、真正有价值的是把模型变成业务入口",
      "如果 BIM 只停留在展示层，项目一旦交付，模型往往很快与现场运营脱节。真正有价值的数字化交付，至少应该具备三项能力：一是资料与构件挂接，查询时能从模型直接找到图纸、验收、保养和变更记录；二是设备与空间定位统一，出现告警时可以迅速落到楼层、房间和系统；三是数据持续沉淀，工单、巡检、能耗和整改记录能够回流，逐步形成可运营的数字资产。这样一来，BIM 的价值就不再停留在交付时点，而是进入项目全生命周期。",
      "",
      "## 三、未来趋势会继续指向统一索引与运营闭环",
      "未来 BIM 的价值会更多体现在三件事：第一，模型轻量化之后，能被驾驶舱、资产台账、告警中心和移动巡检等更多岗位真正调用；第二，构件、空间、设备、资料与责任记录形成统一索引，避免“系统很多、链路很散”的问题；第三，AI 应用开始建立在可信的工程语料和空间上下文之上，而不是停留在孤立文档问答。谁先把这些底层能力打通，谁就更容易把项目交付成果延伸成后续运营能力。",
      "",
      "## 四、这正是卓羽智能更适合切入的地方",
      `卓羽智能定位为${knowledgeProfile.positioning}，关注的不是单一展示页面，而是“感知接入 → BIM建模 → 数据治理 → AI预警 → 工单闭环 → 运营决策”的完整链路。在这条链路里，${(styleProfile?.business_terms || knowledgeProfile.capabilities || config.style_policy?.business_terms || []).slice(0, 6).join("、")}等能力并不是孤立模块，而是围绕“交付即资产、上线即可运营”去协同。对客户而言，这意味着系统上线后不是多一套孤立工具，而是把交付成果继续延伸为运营入口，把一次性交付变成长期可用的资产能力。`,
      "",
      "## 五、项目启动前，不妨先问这三个问题",
      "第一，现有资料是否能够按构件、空间和设备建立统一目录；第二，现场设备告警是否能够定位到模型和空间，而不是只停留在台账编号；第三，后续巡检、维保、整改和能耗分析是否能够回到同一条资产链路。如果这三个问题还没有清晰答案，BIM 数字化交付就还有继续往前做的空间。对于正在推进智慧建筑、数字化交付或运营系统升级的项目来说，越早把模型、资料、设备和运营数据接到一起，后续系统价值就越容易被真正看见。",
      "",
      "## 六、落地时最容易被忽略的环节",
      "在很多项目里，大家往往最先关注模型展示效果，或者更关注系统上线节点，但真正决定后续长期价值的，往往是几个不那么“显眼”的基础动作：资料命名是否统一、构件编码是否稳定、空间层级是否清晰、设备点位是否能与模型关系对上、历史记录是否能持续回流。如果这些基础动作没有提前打好，后面即便接入更多场景，也很容易再次回到“信息分散、链路断开、重复处理”的状态。因此，数字化交付要真正做好，不能只看交付节点，更要看运营阶段是不是能持续接得住、用得起、沉淀得下来。",
      "",
      "## 七、结语",
      "BIM 的下一阶段价值，不在于模型做得更大、更炫，而在于它能不能真正进入运营、服务决策、沉淀资产。对客户来说，数字化建设不应停留在“看得见模型”，而应进一步做到“查得到资料、管得住设备、追得起过程、沉淀成资产”。这也是卓羽智能持续建设 BIM + AIoT + 数据运营能力的核心方向。对于希望把项目成果转化为长期数字能力的团队来说，现在更值得做的，不是再增加一层展示，而是把模型、资料、设备和运营数据真正接到一起，让 BIM 从交付成果变成业务入口。"
    ].join("\n"),
    cover_image_prompt: "蓝白科技风，现代建筑剖面或轻量化BIM模型与资料目录、设备点位、运营驾驶舱信息形成联动，体现工程可信、系统集成能力和数字化交付从资料归档走向运营资产。",
    inline_image_suggestions: [
      "BIM模型、图纸资料、设备台账统一索引到运营资产底座的流程图",
      "建筑运营驾驶舱：告警、工单、能耗、空间定位联动的界面示意",
      "从竣工资料交付到运营资产沉淀的阶段对比图"
    ],
    source_digest: sourceDigest,
    editorial_checklist: [
      "标题是否准确，避免夸大行业结论",
      "外部资讯是否只做转述和评论，不复制原文",
      "是否明确结合卓羽智能BIM、AIoT、数字化交付和运营闭环能力",
      "是否避免未经证实的数据、政策和客户承诺",
      "是否适合进入微信图文模板生成"
    ],
    tags: ["BIM", "数字化交付", "智慧建筑", "建筑数据治理", "卓羽智能"],
    source_links: links,
    cta: {
      heading: "进一步了解",
      body: "如果你正在推进 BIM 数字化交付、智慧建筑运营或交付平台升级，关键不是再增加一个展示页面，而是把模型、资料、设备和运营数据真正连成一套可持续使用的系统。",
      button_text: "关注卓羽智能",
      button_hint: "持续获取 BIM 数字化交付、智慧建筑运营与建筑数据治理相关内容。"
    }
  };
}

function fallbackSelfCheck(draft) {
  return {
    verdict: draft.risk_level === "high" ? "revise" : "approve",
    notes: [
      "检查标题是否存在夸大和绝对化表述。",
      "确认来源链接与业务结合是否充足。",
      "保持工程可信和客户理解导向。"
    ]
  };
}

function normalizeGeneratedCta(rawCta, fallbackCta) {
  if (!rawCta) return fallbackCta;
  if (typeof rawCta === "string") return rawCta.trim() || fallbackCta;
  if (Array.isArray(rawCta)) {
    const text = rawCta.map((item) => String(item || "").trim()).filter(Boolean).join(" ");
    return text || fallbackCta;
  }
  if (typeof rawCta === "object") {
    const heading = String(rawCta.heading || rawCta.title || "进一步了解").trim();
    const body = [
      rawCta.body,
      rawCta.text,
      rawCta.summary,
      rawCta.copy
    ]
      .map((item) => String(item || "").trim())
      .filter(Boolean)[0];
    const buttonText = String(rawCta.button_text || rawCta.buttonText || "").trim();
    const buttonHint = String(rawCta.button_hint || rawCta.buttonHint || "").trim();

    if (!body && !buttonText && !buttonHint) return fallbackCta;
    return {
      type: String(rawCta.type || "cta").trim() || "cta",
      heading: heading || "进一步了解",
      body: body || fallbackCta,
      button_text: buttonText,
      button_hint: buttonHint
    };
  }
  return fallbackCta;
}

function sanitizeArticleBody(body, fallbackContent) {
  const sourceTitle = fallbackContent.source_digest?.[0]?.title || "相关行业动态";
  const sourceTrend = fallbackContent.source_digest?.[0]?.trend_summary || "行业正在从展示导向走向可运营、可追踪、可闭环的数字化建设阶段。";
  const cleaned = String(body || "")
    .replace(
      "从行业资讯切入，解释其对业主、施工、运维和数字化交付的实际影响，再落到卓羽智能的可交付能力。",
      `围绕“${sourceTitle}”这一类行业动态，可以看到一个更明确的变化：${sourceTrend}`
    );
  return cleaned.trim();
}

async function enforceWechatArticleLength(content, fallbackContent, { config, llmRuntime, store, topicId }) {
  const range = getArticleLengthRange(config);
  const currentLength = countArticleCharacters(content.body);
  if (currentLength >= range.min_chars && currentLength <= range.max_chars) {
    return { content, revised: false, body_length: currentLength };
  }

  const revised = await llmRuntime.completeJson({
    purpose: "wechat_article_length_revision",
    system: "你是卓羽智能的资深服务号总编。请在保持既有观点、结构和品牌口径的前提下，把文章修订到指定长度区间。不要输出思维链，不要输出<think>标签，不要解释过程，只返回 JSON。",
    prompt: JSON.stringify({
      target_range: range,
      current_length: currentLength,
      title: content.title,
      summary: content.summary,
      lead: content.lead,
      body_markdown: content.body,
      must_keep: [
        "保留卓羽智能的品牌定位与工程可信表达",
        "保留行业趋势、业务结合、客户启发和结尾 CTA",
        "正文保持微信服务号长文口吻，适合 1500-2000 字阅读",
        "不要编造客户案例、政策条文或具体数据"
      ]
    }, null, 2),
    mockObject: () => ({
      summary: content.summary,
      lead: content.lead,
      body_markdown: content.body
    }),
    onFallback: async (detail) => store?.logHealing?.("article_length_llm_fallback", { topic_id: topicId, ...detail })
  });

  const revisedContent = {
    ...content,
    summary: sentenceLimit(revised.object.summary || content.summary, 120),
    lead: revised.object.lead || content.lead,
    body: sanitizeArticleBody(revised.object.body_markdown || content.body, fallbackContent)
  };

  const revisedLength = countArticleCharacters(revisedContent.body);
  const originalDistance = rangeDistance(currentLength, range);
  const revisedDistance = rangeDistance(revisedLength, range);

  if (revisedDistance <= originalDistance) {
    return { content: revisedContent, revised: true, body_length: revisedLength };
  }

  return { content, revised: false, body_length: currentLength };
}

export async function generateWechatArticleDraft(state, config, knowledgeProfile, styleProfile, llmRuntime, store, options = {}) {
  const topic = pickTopic(state, options.topic_id);
  if (!topic) {
    const error = new Error("No topic candidates available. Run /runs/search first.");
    error.statusCode = 409;
    throw error;
  }

  const links = sourceLinksFor(state, topic);
  const insights = relatedInsights(state, topic);
  const fallbackContent = fallbackWechatArticleContent(topic, links, insights, knowledgeProfile, styleProfile, config);
  const llm = await llmRuntime.completeJson({
    purpose: "wechat_article_generation",
    system: "你是卓羽智能的服务号内容编辑。请根据行业资讯、公司业务口径和风格约束，生成一篇适合微信服务号的原创文章草稿，要求专业、克制、工程可信、便于客户理解。不要输出思维链，不要输出<think>标签，不要解释生成过程。不要把内部写作提示、策划语句或任务说明原样写进正文。",
    prompt: JSON.stringify({
      topic: {
        title: topic.title,
        core_angle: topic.core_angle,
        company_relevance: topic.company_relevance,
        risk_level: topic.risk_level
      },
      article_length_range: getArticleLengthRange(config),
      writing_rules: {
        must_do: [
          "先用真实行业动态切入，再落到卓羽智能的业务结合",
          "结合公司定位与项目落地能力，不写泛泛而谈的科技口号",
          "正文里体现客户视角、工程实施和运营闭环价值",
          "正文目标长度控制在 1500-2000 字"
        ],
        must_not_do: [
          "不要直接复制外部资讯原文",
          "不要把内部策划提示语写进正文",
          "不要写夸大承诺、绝对化判断或未经证实的数据"
        ]
      },
      style_profile: {
        positioning: styleProfile?.positioning,
        voice: styleProfile?.voice,
        business_terms: styleProfile?.business_terms,
        avoid_terms: styleProfile?.avoid_terms,
        preferred_title_pattern: styleProfile?.prompt_hints?.preferred_title_pattern,
        cta_hint: styleProfile?.cta_hint,
        structure_hints: styleProfile?.structure_hints,
        history_reference_titles: styleProfile?.history_reference_titles?.slice(0, 6),
        knowledge_snippets: styleProfile?.knowledge_snippets?.slice(0, 5)
      },
      knowledge_profile: {
        snippets: knowledgeProfile.snippets?.slice(0, 5)
      },
      source_digest: fallbackContent.source_digest
    }, null, 2),
    mockObject: () => ({
      title: fallbackContent.title,
      alternative_titles: fallbackContent.alternative_titles,
      summary: fallbackContent.summary,
      lead: fallbackContent.lead,
      body_markdown: fallbackContent.body,
      cover_image_prompt: fallbackContent.cover_image_prompt,
      inline_image_suggestions: fallbackContent.inline_image_suggestions,
      tags: fallbackContent.tags,
      cta: fallbackContent.cta
    }),
    onFallback: async (detail) => store?.logHealing?.("article_llm_fallback", { topic_id: topic.id, ...detail })
  });

  let content = {
    ...fallbackContent,
    title: llm.object.title || fallbackContent.title,
    alternative_titles: llm.object.alternative_titles || fallbackContent.alternative_titles,
    summary: sentenceLimit(llm.object.summary || fallbackContent.summary, 120),
    lead: llm.object.lead || fallbackContent.lead,
    body: sanitizeArticleBody(llm.object.body_markdown || fallbackContent.body, fallbackContent),
    cover_image_prompt: llm.object.cover_image_prompt || fallbackContent.cover_image_prompt,
    inline_image_suggestions: llm.object.inline_image_suggestions || fallbackContent.inline_image_suggestions,
    tags: llm.object.tags || fallbackContent.tags,
    cta: normalizeGeneratedCta(llm.object.cta, fallbackContent.cta)
  };

  const enforcedLength = await enforceWechatArticleLength(content, fallbackContent, {
    config,
    llmRuntime,
    store,
    topicId: topic.id
  });
  content = enforcedLength.content;

  const selfCheck = await llmRuntime.completeJson({
    purpose: "wechat_article_self_check",
    system: "你是内容质检助手。请对服务号文章草稿做发布前自检，给出 verdict 和最多三条审校建议。不要输出思维链，不要输出<think>标签。",
    prompt: JSON.stringify({
      title: content.title,
      summary: content.summary,
      body: sentenceLimit(content.body, 2600),
      body_length: countArticleCharacters(content.body),
      target_length_range: getArticleLengthRange(config),
      risk_level: topic.risk_level,
      avoid_terms: styleProfile?.avoid_terms || config.style_policy?.avoid || []
    }, null, 2),
    mockObject: () => fallbackSelfCheck({ risk_level: topic.risk_level }),
    onFallback: async (detail) => store?.logHealing?.("self_check_llm_fallback", { topic_id: topic.id, ...detail })
  });

  return {
    id: makeId("draft"),
    content_type: CONTENT_TYPES.WECHAT_ARTICLE,
    status: DRAFT_STATUS.DRAFT,
    topic_id: topic.id,
    title: content.title,
    risk_level: topic.risk_level,
    source_links: links,
    content,
    llm_trace: llm.trace,
    self_check: selfCheck.object,
    style_profile_version: styleProfile?.version || null,
    created_at: nowIso(),
    updated_at: nowIso()
  };
}

export async function generateVideoDraft(state, config, knowledgeProfile, options = {}) {
  const topic = pickTopic(state, options.topic_id);
  if (!topic) {
    const error = new Error("No topic candidates available. Run /runs/search first.");
    error.statusCode = 409;
    throw error;
  }

  const articleDraft = options.article_draft_id
    ? state.drafts.find((draft) => draft.id === options.article_draft_id)
    : state.drafts.find((draft) => draft.topic_id === topic.id && draft.content_type === CONTENT_TYPES.WECHAT_ARTICLE);

  const content = buildVideoScript(topic, articleDraft, knowledgeProfile);
  const draft = {
    id: makeId("draft"),
    content_type: CONTENT_TYPES.CHANNELS_VIDEO,
    status: DRAFT_STATUS.DRAFT,
    topic_id: topic.id,
    title: content.title,
    risk_level: topic.risk_level,
    source_links: sourceLinksFor(state, topic),
    content,
    render_result: null,
    created_at: nowIso(),
    updated_at: nowIso()
  };

  draft.render_result = await renderReviewVideo(draft, {
    render: config.video_template?.render_video_file !== false && options.render_video !== false
  });
  return draft;
}

export function generateSeoPageDraft(state, config, knowledgeProfile, options = {}) {
  const topic = pickTopic(state, options.topic_id);
  if (!topic) {
    const error = new Error("No topic candidates available. Run /runs/search first.");
    error.statusCode = 409;
    throw error;
  }

  const slug = `${config.seo_policy?.slug_prefix || "insights"}/${toSlug(topic.title)}`;
  const title = topic.title.replace(/^.*?：/, "");
  const links = sourceLinksFor(state, topic);
  const content = {
    seo_title: `${title} | 卓羽智能BIM数字化交付观察`,
    meta_description: sentenceLimit(`围绕${title}，解读BIM数字化交付、智慧建筑运营和建筑数据治理趋势。`, 150),
    keywords: ["BIM数字化交付", "智慧建筑运营", "BIM+AI", "建筑数据治理", "卓羽智能"],
    slug,
    h1: title,
    outline: [
      "行业趋势与客户痛点",
      "BIM数字化交付为什么需要数据治理",
      "卓羽智能的建筑空间数字运营能力",
      "适合落地的客户场景",
      "相关阅读与解决方案入口"
    ],
    body: [
      `# ${title}`,
      "",
      "BIM、AIoT 和建筑数据治理正在一起改变项目交付与运营方式。对客户而言，关键不是多一个展示系统，而是让模型、资料、设备和运营记录形成可复用的数据资产。",
      "",
      `卓羽智能作为${knowledgeProfile.positioning}，更适合从数字化交付、3D轻量化、BIM/GIS融合、湖仓一体和运营闭环角度解读这类趋势。`,
      "",
      "官网页面建议配套放置：BIM数据底座流程图、建筑运营驾驶舱示意、相关项目方案入口和咨询 CTA。"
    ].join("\n"),
    internal_links: [
      "/solutions/digital-delivery",
      "/solutions/smart-building-operations",
      "/cases"
    ],
    source_links: links
  };

  return {
    id: makeId("draft"),
    content_type: CONTENT_TYPES.SEO_PAGE,
    status: DRAFT_STATUS.DRAFT,
    topic_id: topic.id,
    title: content.seo_title,
    risk_level: topic.risk_level,
    source_links: links,
    content,
    created_at: nowIso(),
    updated_at: nowIso()
  };
}

export function reviseDraftContent(draft, instruction) {
  const note = String(instruction || "根据主 Agent 意见进行克制、专业、工程可信的修订。").trim();
  const revised = structuredClone(draft);
  revised.content.revision_note = note;

  if (revised.content_type === CONTENT_TYPES.WECHAT_ARTICLE && revised.content.body) {
    revised.content.body += `\n\n> 修订说明：${note}`;
  }
  if (revised.content_type === CONTENT_TYPES.CHANNELS_VIDEO && revised.content.voiceover) {
    revised.content.voiceover += `\n\n补充说明：${note}`;
  }
  if (revised.content_type === CONTENT_TYPES.SEO_PAGE && revised.content.body) {
    revised.content.body += `\n\n## 内容修订说明\n${note}`;
  }

  revised.status = DRAFT_STATUS.DRAFT;
  revised.updated_at = nowIso();
  return revised;
}
