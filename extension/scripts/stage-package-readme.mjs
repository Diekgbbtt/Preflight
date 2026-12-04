// VSCE only collects files within the extension package.
import { copyFile } from "node:fs/promises";

await copyFile(new URL("../../README.md", import.meta.url), new URL("../dist/README.md", import.meta.url));
