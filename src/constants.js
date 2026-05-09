export const CONTENT_TYPES = {
  WECHAT_ARTICLE: "wechat_article",
  CHANNELS_VIDEO: "channels_video",
  SEO_PAGE: "seo_page"
};

export const DRAFT_STATUS = {
  DRAFT: "draft",
  REVIEWING: "reviewing",
  APPROVED: "approved",
  TEMPLATE_READY: "template_ready",
  REJECTED: "rejected",
  SCHEDULED: "scheduled",
  PUBLISH_PENDING: "publish_pending",
  PUBLISHED: "published",
  FAILED: "failed"
};

export const REVIEW_DECISIONS = {
  APPROVE: "approve",
  REVISE: "revise",
  REJECT: "reject",
  AUTO_PUBLISH_ALLOWED: "auto_publish_allowed"
};

export const BUSINESS_TAGS = [
  "BIM",
  "AIoT",
  "数字化交付",
  "3D轻量化",
  "BIM/GIS融合",
  "湖仓一体",
  "建筑AI智能体",
  "数据治理",
  "运营闭环",
  "智慧建筑",
  "建筑运维",
  "数字资产"
];

export const TEMPLATE_VERSIONS = {
  BRANDED_V1: "branded_v1",
  CLASSIC_V1: "classic_v1"
};

export const TUNING_STATUS = {
  PENDING: "pending",
  APPLIED: "applied",
  ROLLED_BACK: "rolled_back"
};

export const DEFAULT_JOBS = [
  {
    id: "job_daily_search",
    type: "scheduled_search",
    status: "active",
    schedule: "09:00 Asia/Shanghai",
    description: "每日采集 BIM 行业资讯"
  },
  {
    id: "job_weekly_article_generation",
    type: "scheduled_generation",
    status: "active",
    schedule: "Monday 10:00 Asia/Shanghai",
    description: "每周生成服务号文章草稿并进入审核流"
  }
];
