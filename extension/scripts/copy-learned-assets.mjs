// Copies the self-contained learned-tier assets into the built extension.
import { cp, mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const scriptDir = dirname(fileURLToPath(import.meta.url));
const source = join(scriptDir, "..", "..", "assets", "learned-tier");
const destination = join(scriptDir, "..", "dist", "learned-tier");
await mkdir(destination, { recursive: true });
await cp(source, destination, { recursive: true });
