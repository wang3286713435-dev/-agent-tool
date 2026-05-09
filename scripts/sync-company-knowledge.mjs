import { cp, mkdir, readdir, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const appRoot = path.resolve(__dirname, "..");
const defaultSource = path.resolve(appRoot, "..", "项目成果归档");
const targetRoot = path.join(appRoot, "references", "company-knowledge");
const allowedExtensions = new Set([".md", ".txt", ".json", ".html", ".csv"]);

async function collectTextFiles(entry, files = []) {
  const info = await stat(entry);
  if (info.isFile()) {
    if (allowedExtensions.has(path.extname(entry).toLowerCase())) files.push(entry);
    return files;
  }

  const children = await readdir(entry, { withFileTypes: true });
  for (const child of children) {
    if (child.name.startsWith(".")) continue;
    await collectTextFiles(path.join(entry, child.name), files);
  }
  return files;
}

function parseArgs(argv) {
  const flags = {};
  for (let index = 0; index < argv.length; index += 1) {
    const item = argv[index];
    if (!item.startsWith("--")) continue;
    const key = item.slice(2);
    const next = argv[index + 1];
    if (!next || next.startsWith("--")) {
      flags[key] = true;
    } else {
      flags[key] = next;
      index += 1;
    }
  }
  return flags;
}

async function main() {
  const flags = parseArgs(process.argv.slice(2));
  const sourceRoot = flags.source ? path.resolve(process.cwd(), flags.source) : defaultSource;
  const snapshotRoot = path.join(targetRoot, "snapshot");
  const files = await collectTextFiles(sourceRoot);

  await rm(snapshotRoot, { recursive: true, force: true });
  await mkdir(snapshotRoot, { recursive: true });

  for (const file of files) {
    const relativePath = path.relative(sourceRoot, file);
    const targetPath = path.join(snapshotRoot, relativePath);
    await mkdir(path.dirname(targetPath), { recursive: true });
    await cp(file, targetPath);
  }

  const manifest = {
    source_root: sourceRoot,
    copied_file_count: files.length,
    copied_at: new Date().toISOString(),
    snapshot_root: snapshotRoot
  };

  await writeFile(
    path.join(targetRoot, "snapshot-manifest.json"),
    `${JSON.stringify(manifest, null, 2)}\n`,
    "utf8"
  );

  console.log(JSON.stringify(manifest, null, 2));
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
