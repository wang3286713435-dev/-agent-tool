import test from "node:test";
import assert from "node:assert/strict";
import os from "node:os";
import path from "node:path";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { generateWechatArticleTemplate } from "../src/template.js";

test("template generation renders structured CTA without object leakage", async () => {
  const tmp = await mkdtemp(path.join(os.tmpdir(), "bim-agent-template-test-"));

  try {
    const draft = {
      id: "draft_test001",
      content_type: "wechat_article",
      status: "approved",
      source_links: ["https://example.com/article"],
      style_profile_version: "style_v1",
      content: {
        title: "一文读懂 BIM 数字化交付为什么正在走向运营资产",
        summary: "围绕 BIM、AIoT 和数据治理，解释数字化交付与后续运营之间的连接关系。",
        lead: "导语测试",
        body: [
          "## 行业资讯解读",
          "这是正文第一段。",
          "",
          "## 与卓羽智能业务结合",
          "这是正文第二段。"
        ].join("\n"),
        cover_image_prompt: "测试封面图提示词",
        inline_image_suggestions: ["流程图", "驾驶舱界面"],
        tags: ["BIM", "数字化交付"],
        cta: {
          type: "cta",
          heading: "进一步了解",
          body: "如果你正在推进 BIM 数字化交付，建议先梳理模型、资料和设备台账之间的挂接关系。",
          button_text: "预约方案沟通",
          button_hint: "可先从数字化交付和运维闭环评估开始。"
        },
        source_digest: [
          {
            company_relevance: "这条行业趋势和卓羽智能的 BIM、AIoT、数据治理能力直接相关。"
          }
        ]
      }
    };

    const config = {
      template_policy: {
        current_version: "branded_v1",
        fallback_version: "classic_v1",
        brand_accent: "#1d4ed8"
      },
      wechat_service_account: {
        account_name: "卓羽智能服务号",
        author: "卓羽智能",
        default_thumb_media_id: "thumb_media_id_mock"
      }
    };

    const styleProfile = {
      version: "style_v1",
      template_guidance: {
        accent_color: "#2563eb"
      }
    };

    const template = await generateWechatArticleTemplate(draft, {
      exportRoot: tmp,
      config,
      styleProfile,
      store: null
    });

    const html = await readFile(template.files.html, "utf8");
    const markdown = await readFile(template.files.markdown, "utf8");
    const payload = JSON.parse(await readFile(template.files.payload, "utf8"));

    assert.doesNotMatch(html, /\[object Object\]/);
    assert.match(html, /进一步了解/);
    assert.match(html, /预约方案沟通/);
    assert.match(html, /可先从数字化交付和运维闭环评估开始/);
    assert.match(html, />行业资讯解读<\/h2>/);
    assert.match(html, />这是正文第一段。<\/p>/);
    assert.doesNotMatch(html, /行业资讯解读\s*这是正文第一段/);

    assert.match(markdown, /## 结语 CTA/);
    assert.match(markdown, /按钮文案：预约方案沟通/);
    assert.equal(payload.wechat_draft_payload.articles[0].thumb_media_id, "thumb_media_id_mock");
    assert.match(payload.content_html, /预约方案沟通/);
  } finally {
    await rm(tmp, { recursive: true, force: true });
  }
});

test("template generation can auto-create a wechat cover asset", async () => {
  const tmp = await mkdtemp(path.join(os.tmpdir(), "bim-agent-template-cover-test-"));

  try {
    const draft = {
      id: "draft_cover001",
      content_type: "wechat_article",
      status: "approved",
      source_links: ["https://example.com/article"],
      style_profile_version: "style_v1",
      content: {
        title: "一文读懂 BIM 数字化交付为什么需要运营闭环",
        summary: "解释 BIM 数字化交付、运维和数据治理之间的关系。",
        lead: "导语测试",
        body: "## 行业资讯解读\n这是正文。",
        cover_image_prompt: "蓝白科技风，BIM模型、建筑体块和运营驾驶舱。",
        inline_image_suggestions: ["流程图"],
        tags: ["BIM"],
        cta: "欢迎关注卓羽智能。",
        source_digest: [
          {
            company_relevance: "与卓羽智能的 BIM 和数据治理能力直接相关。"
          }
        ]
      }
    };

    const config = {
      template_policy: {
        current_version: "branded_v1",
        fallback_version: "classic_v1",
        brand_accent: "#1d4ed8"
      },
      image_generation: {
        enabled: true,
        auto_generate_wechat_cover: true
      },
      wechat_service_account: {
        account_name: "卓羽智能服务号",
        author: "卓羽智能",
        default_thumb_media_id: null
      },
      style_policy: {
        business_terms: ["BIM", "AIoT", "数字化交付"]
      }
    };

    const styleProfile = {
      version: "style_v1",
      business_terms: ["BIM", "AIoT", "数字化交付"],
      template_guidance: {
        accent_color: "#2563eb"
      }
    };

    const coverImageGenerator = async () => ({
      id: "cover_test001",
      provider: "openai",
      model: "gpt-image-2",
      prompt: "test prompt",
      file_path: path.join(tmp, "exports/wechat-covers/cover_test001.png"),
      prompt_path: path.join(tmp, "exports/wechat-covers/cover_test001.prompt.txt"),
      size: "1536x1024",
      quality: "medium",
      latency_ms: 1234
    });

    const wechatThumbUploader = async () => ({
      media_id: "MEDIA_ID_AUTO_001",
      url: "https://mmbiz.qpic.cn/auto-cover.jpg"
    });

    const template = await generateWechatArticleTemplate(draft, {
      exportRoot: tmp,
      config,
      styleProfile,
      store: null,
      coverImageGenerator,
      wechatThumbUploader
    });

    assert.equal(template.payload.thumb_media_id, "MEDIA_ID_AUTO_001");
    assert.equal(template.payload.cover_asset.media_id, "MEDIA_ID_AUTO_001");
    assert.equal(template.payload.cover_asset.provider, "openai");
    assert.equal(template.payload.wechat_draft_payload.articles[0].thumb_media_id, "MEDIA_ID_AUTO_001");
  } finally {
    await rm(tmp, { recursive: true, force: true });
  }
});
