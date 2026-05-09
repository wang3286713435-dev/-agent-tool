import { existsSync, readFileSync } from "node:fs";

function parseEnvValue(rawValue) {
  const value = String(rawValue || "").trim();
  if (!value) return "";

  if ((value.startsWith("\"") && value.endsWith("\"")) || (value.startsWith("'") && value.endsWith("'"))) {
    return value.slice(1, -1);
  }

  return value.replace(/\s+#.*$/, "").trim();
}

function parseEnvFile(raw) {
  const entries = [];
  for (const line of String(raw || "").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;

    const match = trimmed.match(/^([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!match) continue;
    entries.push([match[1], parseEnvValue(match[2])]);
  }
  return entries;
}

function loadEnvFile(filePath) {
  if (!existsSync(filePath)) return;
  const raw = readFileSync(filePath, "utf8");
  for (const [key, value] of parseEnvFile(raw)) {
    if (process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
}

export function loadEnvironmentFiles(filePaths = []) {
  for (const filePath of filePaths) {
    loadEnvFile(filePath);
  }
}
