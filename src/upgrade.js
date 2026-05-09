import { execFile } from "node:child_process";
import { cp, mkdir, mkdtemp, readFile, readdir, rm, stat, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { APP_ROOT } from "./config.js";
import { APP_MANIFEST_FILENAME, loadAgentAppManifest } from "./app-manifest.js";

const execFileAsync = promisify(execFile);

function timestampToken() {
  return new Date().toISOString().replace(/[:.]/g, "-");
}

async function pathExists(targetPath) {
  try {
    await stat(targetPath);
    return true;
  } catch {
    return false;
  }
}

function resolveUserPath(inputPath, appRoot = APP_ROOT) {
  if (!inputPath) {
    const error = new Error("Missing package path.");
    error.statusCode = 400;
    throw error;
  }
  return path.isAbsolute(inputPath) ? inputPath : path.resolve(appRoot, inputPath);
}

async function extractArchive(packagePath, stagingDir) {
  await execFileAsync("tar", ["-xzf", packagePath, "-C", stagingDir]);
  const entries = await readdir(stagingDir, { withFileTypes: true });
  const visibleEntries = entries.filter((entry) => !entry.name.startsWith("."));
  if (visibleEntries.length === 1 && visibleEntries[0].isDirectory()) {
    return path.join(stagingDir, visibleEntries[0].name);
  }
  return stagingDir;
}

async function resolveBundleRoot(packagePath) {
  const info = await stat(packagePath);
  if (info.isDirectory()) {
    return { bundleRoot: packagePath, stagingRoot: null };
  }
  if (!info.isFile() || !/\.(?:tgz|tar\.gz)$/i.test(packagePath)) {
    const error = new Error("Upgrade package must be a directory or .tar.gz/.tgz archive.");
    error.statusCode = 400;
    throw error;
  }
  const stagingRoot = await mkdtemp(path.join(os.tmpdir(), "bim-agent-upgrade-"));
  const bundleRoot = await extractArchive(packagePath, stagingRoot);
  return { bundleRoot, stagingRoot };
}

function validateCompatibility(currentManifest, candidateManifest) {
  if (currentManifest.app_id !== candidateManifest.app_id) {
    const error = new Error(`Upgrade package app_id mismatch: ${candidateManifest.app_id}`);
    error.statusCode = 409;
    throw error;
  }
}

export async function inspectAgentUpgradePackage(packagePath, options = {}) {
  const appRoot = options.appRoot || APP_ROOT;
  const currentManifest = await loadAgentAppManifest(appRoot);
  const resolvedPath = resolveUserPath(packagePath, appRoot);
  const { bundleRoot, stagingRoot } = await resolveBundleRoot(resolvedPath);

  try {
    const candidateManifest = await loadAgentAppManifest(bundleRoot);
    validateCompatibility(currentManifest, candidateManifest);

    return {
      current_manifest: currentManifest,
      candidate_manifest: candidateManifest,
      package_path: resolvedPath,
      bundle_root: bundleRoot,
      compatible: true,
      restart_required: candidateManifest.self_upgrade?.restart_required !== false
    };
  } finally {
    if (stagingRoot) {
      await rm(stagingRoot, { recursive: true, force: true });
    }
  }
}

export async function applyAgentUpgrade(packagePath, options = {}) {
  const appRoot = options.appRoot || APP_ROOT;
  const actor = options.actor || "master_agent";
  const currentManifest = await loadAgentAppManifest(appRoot);
  const resolvedPath = resolveUserPath(packagePath, appRoot);
  const { bundleRoot, stagingRoot } = await resolveBundleRoot(resolvedPath);

  try {
    const candidateManifest = await loadAgentAppManifest(bundleRoot);
    validateCompatibility(currentManifest, candidateManifest);

    const currentPaths = currentManifest.self_upgrade?.upgradeable_paths || [];
    const candidatePaths = candidateManifest.self_upgrade?.upgradeable_paths || [];
    const upgradeablePaths = [...new Set([...currentPaths, ...candidatePaths, APP_MANIFEST_FILENAME])];
    const backupsRoot = path.join(appRoot, candidateManifest.self_upgrade?.backup_dir || currentManifest.self_upgrade?.backup_dir || ".upgrade/backups");
    const backupRoot = path.join(backupsRoot, `${timestampToken()}-${currentManifest.release_version}`);
    const appliedPaths = [];

    await mkdir(backupRoot, { recursive: true });

    for (const relativePath of upgradeablePaths) {
      const currentPath = path.join(appRoot, relativePath);
      if (await pathExists(currentPath)) {
        await mkdir(path.dirname(path.join(backupRoot, relativePath)), { recursive: true });
        await cp(currentPath, path.join(backupRoot, relativePath), { recursive: true });
      }
    }

    for (const relativePath of upgradeablePaths) {
      const nextPath = path.join(bundleRoot, relativePath);
      if (!await pathExists(nextPath)) continue;
      const targetPath = path.join(appRoot, relativePath);
      await rm(targetPath, { recursive: true, force: true });
      await mkdir(path.dirname(targetPath), { recursive: true });
      await cp(nextPath, targetPath, { recursive: true });
      appliedPaths.push(relativePath);
    }

    const report = {
      applied_at: new Date().toISOString(),
      actor,
      package_path: resolvedPath,
      previous_version: currentManifest.release_version,
      applied_version: candidateManifest.release_version,
      backup_root: backupRoot,
      applied_paths: appliedPaths,
      restart_required: candidateManifest.self_upgrade?.restart_required !== false
    };

    const upgradeMetaPath = path.join(appRoot, ".upgrade", "last-upgrade.json");
    await mkdir(path.dirname(upgradeMetaPath), { recursive: true });
    await writeFile(upgradeMetaPath, `${JSON.stringify(report, null, 2)}\n`, "utf8");

    return report;
  } finally {
    if (stagingRoot) {
      await rm(stagingRoot, { recursive: true, force: true });
    }
  }
}

export async function readLastUpgradeReport(appRoot = APP_ROOT) {
  const targetPath = path.join(appRoot, ".upgrade", "last-upgrade.json");
  try {
    const raw = await readFile(targetPath, "utf8");
    return JSON.parse(raw);
  } catch {
    return null;
  }
}
