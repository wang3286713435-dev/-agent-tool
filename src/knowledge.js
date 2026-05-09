import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import { BUSINESS_TAGS } from "./constants.js";
import { containsAny, scoreByTerms, sentenceLimit } from "./utils.js";

const TEXT_EXTENSIONS = new Set([".md", ".txt", ".json", ".html", ".csv"]);
const MAX_FILES = 90;
const MAX_FILE_CHARS = 12000;
const MAX_TOTAL_CHARS = 280000;

async function collectTextFiles(entry, files = []) {
  if (files.length >= MAX_FILES) return files;
  let info;
  try {
    info = await stat(entry);
  } catch {
    return files;
  }

  if (info.isFile()) {
    if (TEXT_EXTENSIONS.has(path.extname(entry).toLowerCase())) files.push(entry);
    return files;
  }

  if (!info.isDirectory()) return files;
  const children = await readdir(entry, { withFileTypes: true });
  for (const child of children) {
    if (files.length >= MAX_FILES) break;
    if (child.name.startsWith(".") || child.name === "node_modules") continue;
    await collectTextFiles(path.join(entry, child.name), files);
  }
  return files;
}

function cleanText(text) {
  return String(text || "")
    .replace(/!\[[^\]]*]\([^)]+\)/g, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function extractSnippets(text, terms) {
  const snippets = [];
  const lower = text.toLowerCase();
  for (const term of terms) {
    const index = lower.indexOf(String(term).toLowerCase());
    if (index >= 0) {
      const start = Math.max(0, index - 90);
      const end = Math.min(text.length, index + 220);
      snippets.push(sentenceLimit(text.slice(start, end), 220));
    }
    if (snippets.length >= 12) break;
  }
  return snippets;
}

export async function loadKnowledgeProfile(config, knowledgePaths) {
  const files = [];
  for (const entry of knowledgePaths) {
    await collectTextFiles(entry, files);
    if (files.length >= MAX_FILES) break;
  }

  let totalChars = 0;
  const documents = [];
  for (const file of files) {
    if (totalChars >= MAX_TOTAL_CHARS) break;
    try {
      const text = cleanText((await readFile(file, "utf8")).slice(0, MAX_FILE_CHARS));
      totalChars += text.length;
      documents.push({
        path: file,
        title: path.basename(file),
        score: scoreByTerms(text, BUSINESS_TAGS),
        text
      });
    } catch {
      // Ignore unreadable project artifacts; the agent can still operate with partial knowledge.
    }
  }

  documents.sort((a, b) => b.score - a.score);
  const corpus = documents.map((doc) => doc.text).join("\n\n");
  const snippets = extractSnippets(corpus, BUSINESS_TAGS);
  const capabilities = BUSINESS_TAGS.filter((term) => containsAny(corpus, [term]));

  return {
    loaded_at: new Date().toISOString(),
    document_count: documents.length,
    total_chars: totalChars,
    positioning: config.style_policy?.positioning || "建筑空间数字运营系统服务商",
    voice: config.style_policy?.voice || "专业、克制、工程可信",
    capabilities,
    snippets,
    top_documents: documents.slice(0, 12).map((doc) => ({
      path: doc.path,
      title: doc.title,
      score: doc.score
    }))
  };
}
