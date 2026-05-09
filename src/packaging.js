import { cp, mkdir, rm, stat } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { execFile } from "node:child_process";
import { APP_ROOT } from "./config.js";
import { loadAgentAppManifest } from "./app-manifest.js";

const execFileAsync = promisify(execFile);

async function pathExists(targetPath) {
  try {
    await stat(targetPath);
    return true;
  } catch {
    return false;
  }
}

async function copyEntry(sourceRoot, targetRoot, relativePath) {
  const sourcePath = path.join(sourceRoot, relativePath);
  if (!await pathExists(sourcePath)) return false;
  const targetPath = path.join(targetRoot, relativePath);
  await mkdir(path.dirname(targetPath), { recursive: true });
  await cp(sourcePath, targetPath, { recursive: true });
  return true;
}

export async function createPortableAgentBundle(options = {}) {
  const appRoot = options.appRoot || APP_ROOT;
  const manifest = await loadAgentAppManifest(appRoot);
  const outputRoot = options.outputDir || path.join(appRoot, manifest.packaging?.portable_bundle_root || "dist");
  const withData = options.withData ?? manifest.packaging?.include_data_by_default ?? true;
  const withExports = options.withExports ?? manifest.packaging?.include_exports_by_default ?? false;
  const bundleName = options.bundleName || `${manifest.package_name}-${manifest.release_version}`;
  const bundleRoot = path.join(outputRoot, bundleName);
  const archivePath = path.join(outputRoot, `${bundleName}.tar.gz`);
  const includedPaths = [];

  await rm(bundleRoot, { recursive: true, force: true });
  await rm(archivePath, { force: true });
  await mkdir(outputRoot, { recursive: true });

  for (const relativePath of manifest.packaging?.include_paths || []) {
    const copied = await copyEntry(appRoot, bundleRoot, relativePath);
    if (copied) includedPaths.push(relativePath);
  }

  if (withData) {
    const copied = await copyEntry(appRoot, bundleRoot, "data");
    if (copied) includedPaths.push("data");
  }

  if (withExports) {
    const copied = await copyEntry(appRoot, bundleRoot, "exports");
    if (copied) includedPaths.push("exports");
  }

  await execFileAsync("tar", ["-czf", archivePath, "-C", outputRoot, bundleName]);

  return {
    bundle_name: bundleName,
    bundle_root: bundleRoot,
    archive_path: archivePath,
    included_paths: includedPaths,
    with_data: withData,
    with_exports: withExports,
    integration_prompt: path.join(bundleRoot, manifest.integration_interface.path)
  };
}
