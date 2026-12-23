// The native builds run this file with Node alone, so nothing here may come from node_modules.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { prepareNativeEnums } from "./native-enum-tags.mts";
import { type NativeDocument } from "./native-union-names.mts";

export type NativePlatform = "android" | "apple";

export const CONTRACT_PATH = path.join(import.meta.dirname, "openapi.json");

/** The contract as one platform's client generator needs it. */
export function projectContract(contract: string, platform: NativePlatform): string {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- `pnpm openapi:generate` writes this file.
  const document = JSON.parse(contract) as NativeDocument;
  prepareNativeEnums(document, platform);
  return `${JSON.stringify(document, null, 2)}\n`;
}

if (import.meta.main) {
  const [platform, output] = process.argv.slice(2);

  if ((platform !== "android" && platform !== "apple") || !output) {
    throw new Error("Usage: node project.mts <android|apple> <output file>");
  }

  mkdirSync(path.dirname(output), { recursive: true });
  writeFileSync(output, projectContract(readFileSync(CONTRACT_PATH, "utf8"), platform));
}
