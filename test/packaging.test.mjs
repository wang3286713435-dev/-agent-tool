import test from "node:test";
import assert from "node:assert/strict";
import os from "node:os";
import path from "node:path";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createPortableAgentBundle } from "../src/packaging.js";
import { inspectAgentUpgradePackage, applyAgentUpgrade } from "../src/upgrade.js";

async function createFixtureApp(rootDir, releaseVersion, readmeText) {
  await mkdir(path.join(rootDir, "src"), { recursive: true });
  await mkdir(path.join(rootDir, "docs"), { recursive: true });
  await mkdir(path.join(rootDir, "data"), { recursive: true });
  await mkdir(path.join(rootDir, "references", "company-knowledge"), { recursive: true });

  await writeFile(path.join(rootDir, "README.md"), `${readmeText}\n`, "utf8");
  await writeFile(path.join(rootDir, "package.json"), `${JSON.stringify({
    name: "bim-content-agent",
    version: releaseVersion,
    type: "module"
  }, null, 2)}\n`, "utf8");
  await writeFile(path.join(rootDir, "src", "server.js"), "console.log('ok');\n", "utf8");
  await writeFile(path.join(rootDir, "docs", "master-agent-operating-prompt.md"), "# prompt\n", "utf8");
  await writeFile(path.join(rootDir, "docs", "master-agent-article-module-handoff.md"), "# handoff\n", "utf8");
  await writeFile(path.join(rootDir, "docs", "master-agent-api.md"), "# api\n", "utf8");
  await writeFile(path.join(rootDir, "references", "company-knowledge", "company.md"), "# knowledge\n", "utf8");
  await writeFile(path.join(rootDir, "data", "state.json"), "{ \"version\": 4 }\n", "utf8");
  await writeFile(path.join(rootDir, ".env"), "SECRET=test\n", "utf8");

  const manifest = {
    schema_version: 1,
    app_id: "com.zhuoyusmart.bim-content-agent",
    app_name: "BIM Content Agent",
    package_name: "bim-content-agent",
    release_version: releaseVersion,
    kind: "master-agent-module",
    integration_interface: {
      type: "markdown_prompt",
      path: "docs/master-agent-operating-prompt.md",
      handoff_path: "docs/master-agent-article-module-handoff.md",
      api_doc_path: "docs/master-agent-api.md"
    },
    runtime: {
      node: ">=20",
      default_port: 4017,
      start_command: "npm start",
      cli_command: "node src/cli.js"
    },
    knowledge: {
      embedded_paths: ["references/company-knowledge"],
      external_paths_allowed: false
    },
    mutable_paths: [".env", "data", "exports", "dist", ".upgrade"],
    packaging: {
      portable_bundle_root: "dist",
      include_paths: ["src", "docs", "references", "README.md", "package.json", "agent-app.manifest.json"],
      include_data_by_default: true,
      include_exports_by_default: false
    },
    self_upgrade: {
      supported: true,
      mode: "release_bundle_apply",
      backup_dir: ".upgrade/backups",
      staging_dir: ".upgrade/staging",
      preserve_paths: [".env", "data", "exports", ".upgrade"],
      upgradeable_paths: ["src", "docs", "references", "README.md", "package.json", "agent-app.manifest.json"],
      restart_required: true
    }
  };

  await writeFile(path.join(rootDir, "agent-app.manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
}

test("portable bundle includes operating prompt and supports controlled upgrade", async () => {
  const tmp = await mkdtemp(path.join(os.tmpdir(), "bim-agent-package-test-"));
  const currentRoot = path.join(tmp, "current-app");
  const nextRoot = path.join(tmp, "next-app");
  const outputRoot = path.join(tmp, "dist");

  try {
    await createFixtureApp(currentRoot, "0.2.0", "# current release");
    await createFixtureApp(nextRoot, "0.2.1", "# upgraded release");

    const currentBundle = await createPortableAgentBundle({
      appRoot: currentRoot,
      outputDir: outputRoot,
      withData: true
    });
    assert.match(currentBundle.archive_path, /0\.2\.0/);

    const promptPath = path.join(currentBundle.bundle_root, "docs", "master-agent-operating-prompt.md");
    const promptText = await readFile(promptPath, "utf8");
    assert.match(promptText, /prompt/);

    const nextBundle = await createPortableAgentBundle({
      appRoot: nextRoot,
      outputDir: outputRoot,
      withData: true
    });

    const inspection = await inspectAgentUpgradePackage(nextBundle.archive_path, {
      appRoot: currentRoot
    });
    assert.equal(inspection.compatible, true);
    assert.equal(inspection.candidate_manifest.release_version, "0.2.1");

    const report = await applyAgentUpgrade(nextBundle.archive_path, {
      appRoot: currentRoot,
      actor: "test_runner"
    });
    assert.equal(report.applied_version, "0.2.1");
    assert.equal(report.restart_required, true);

    const upgradedReadme = await readFile(path.join(currentRoot, "README.md"), "utf8");
    assert.match(upgradedReadme, /upgraded release/);

    const envText = await readFile(path.join(currentRoot, ".env"), "utf8");
    assert.match(envText, /SECRET=test/);

    const stateText = await readFile(path.join(currentRoot, "data", "state.json"), "utf8");
    assert.match(stateText, /"version": 4/);
  } finally {
    await rm(tmp, { recursive: true, force: true });
  }
});
