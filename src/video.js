import { access, mkdir, writeFile } from "node:fs/promises";
import { spawn, spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { makeId, sentenceLimit } from "./utils.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_ROOT = path.resolve(__dirname, "..");
const FONT_FILE = "/System/Library/Fonts/STHeiti Medium.ttc";

function hasCommand(command) {
  const result = spawnSync("which", [command], { stdio: "ignore" });
  return result.status === 0;
}

async function fileExists(filePath) {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
}

function run(command, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: ["ignore", "pipe", "pipe"] });
    let stderr = "";
    child.stderr.on("data", (chunk) => {
      stderr += chunk.toString("utf8");
    });
    child.on("close", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${command} exited with ${code}: ${stderr.slice(-1000)}`));
    });
  });
}

export function buildVideoScript(topic, articleDraft, knowledgeProfile) {
  const title = topic?.title || articleDraft?.content?.title || "BIM数字化交付趋势解读";
  const voiceover = [
    `大家好，今天用一分钟看懂一个 BIM 行业趋势：${title}。`,
    "过去很多项目把 BIM 当成交付文件或展示模型，但客户真正需要的是可持续运营的数字资产。",
    `结合卓羽智能的${(knowledgeProfile.capabilities || ["BIM", "AIoT", "数据治理"]).slice(0, 4).join("、")}能力，我们更关注模型、资料、设备和工单之间能不能形成闭环。`,
    "这意味着，BIM 不是单独存在的模型，而是连接数字化交付、智慧建筑运营和建筑 AI 智能体的基础底座。",
    "如果项目正在推进数字化交付或智慧建筑建设，可以优先检查三件事：数据是否可追溯，模型是否可交互，运营动作是否可闭环。"
  ].join("\n");

  return {
    title,
    duration_seconds: 90,
    voiceover,
    storyboard: [
      {
        scene: 1,
        duration_seconds: 15,
        visual: "BIM模型、工程资料、设备点位汇入统一数据底座",
        caption: "从BIM模型到可运营数字资产"
      },
      {
        scene: 2,
        duration_seconds: 25,
        visual: "建筑运营驾驶舱展示告警、工单、能耗和空间定位",
        caption: "BIM + AIoT + 数据治理形成闭环"
      },
      {
        scene: 3,
        duration_seconds: 25,
        visual: "客户问题到卓羽智能解决方案的三步路径",
        caption: "让模型、资料、设备和空间可查可管"
      }
    ],
    subtitles: voiceover.split("\n").map((line, index) => ({
      index: index + 1,
      start_seconds: index * 14,
      end_seconds: index * 14 + 12,
      text: line
    })),
    cover_title: sentenceLimit(title, 24),
    description: "一分钟理解BIM数字化交付与智慧建筑运营趋势。",
    hashtags: ["BIM", "数字化交付", "智慧建筑", "卓羽智能"]
  };
}

export async function renderReviewVideo(videoDraft, options = {}) {
  if (options.render === false) {
    return {
      status: "skipped",
      reason: "Video rendering disabled by caller."
    };
  }

  if (!hasCommand("ffmpeg")) {
    return {
      status: "skipped",
      reason: "ffmpeg is not installed; generated script and storyboard only."
    };
  }

  const exportDir = path.join(options.exportDir || APP_ROOT, "exports/videos");
  await mkdir(exportDir, { recursive: true });
  const assetId = makeId("video");
  const textPath = path.join(exportDir, `${assetId}.txt`);
  const videoPath = path.join(exportDir, `${assetId}.mp4`);
  const voiceoverPath = path.join(exportDir, `${assetId}-voiceover.txt`);

  const slideText = [
    videoDraft.content.cover_title,
    "",
    ...videoDraft.content.storyboard.map((scene) => scene.caption),
    "",
    "卓羽智能 | BIM内容增长 Agent 自动成片草稿"
  ].join("\n");
  await writeFile(textPath, slideText, "utf8");
  await writeFile(voiceoverPath, videoDraft.content.voiceover, "utf8");

  const fontAvailable = await fileExists(FONT_FILE);
  const drawText = [
    fontAvailable ? `fontfile=${FONT_FILE}` : "",
    `textfile=${textPath}`,
    "fontcolor=white",
    "fontsize=42",
    "line_spacing=16",
    "x=(w-text_w)/2",
    "y=(h-text_h)/2",
    "box=1",
    "boxcolor=0x0f1f35cc",
    "boxborderw=28"
  ].filter(Boolean).join(":");

  try {
    await run("ffmpeg", [
      "-y",
      "-f", "lavfi",
      "-i", "color=c=0b1220:s=1280x720:d=16",
      "-vf", `drawtext=${drawText}`,
      "-pix_fmt", "yuv420p",
      videoPath
    ]);
  } catch (error) {
    if (!String(error.message).includes("drawtext")) throw error;
    await run("ffmpeg", [
      "-y",
      "-f", "lavfi",
      "-i", "color=c=0b1220:s=1280x720:d=16",
      "-pix_fmt", "yuv420p",
      videoPath
    ]);
    return {
      status: "rendered_placeholder",
      video_file: videoPath,
      voiceover_file: voiceoverPath,
      text_overlay_file: textPath,
      note: "ffmpeg is available but drawtext is not enabled; generated a reviewable placeholder MP4 plus voiceover/storyboard text."
    };
  }

  return {
    status: "rendered",
    video_file: videoPath,
    voiceover_file: voiceoverPath,
    note: "MVP creates a reviewable silent video plus voiceover text. TTS/digital-human connectors can replace this renderer later."
  };
}
