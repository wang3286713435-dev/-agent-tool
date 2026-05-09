import path from "node:path";
import { fileURLToPath } from "node:url";
import { createPortableAgentBundle } from "../src/packaging.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const appRoot = path.resolve(__dirname, "..");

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

const flags = parseArgs(process.argv.slice(2));

const result = await createPortableAgentBundle({
  appRoot,
  outputDir: flags.output ? path.resolve(process.cwd(), flags.output) : undefined,
  withData: flags["with-data"] === undefined ? undefined : flags["with-data"] !== "false",
  withExports: flags["with-exports"] === undefined ? undefined : flags["with-exports"] !== "false"
});

console.log(JSON.stringify(result, null, 2));
