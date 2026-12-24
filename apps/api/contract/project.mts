// The native builds run this file with Node alone, so nothing here may come from node_modules.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { withoutDeprecated, withoutEvents } from "./contract-parts.mts";
import { prepareNativeEnums } from "./native-enum-tags.mts";
import { openNestedIds } from "./native-nested-ids.mts";
import { type NativeDocument } from "./native-union-names.mts";

export type NativePlatform = "android" | "apple";

export const CONTRACT_PATH = path.join(import.meta.dirname, "openapi.json");
/** The schools' own apps read this one, and no learner's app loads it. */
export const SCHOOLS_CONTRACT_PATH = path.join(import.meta.dirname, "schools-openapi.json");

/** A contract with the names and shapes one platform's client generator needs. */
export function prepareContract(contract: object, platform: NativePlatform): NativeDocument {
  const document: NativeDocument = structuredClone(contract);
  prepareNativeEnums(document, platform);

  if (platform === "android") {
    openNestedIds(document);
  }

  return document;
}

/**
 * The contract one platform's client is generated from: without what's `deprecated`, which only older
 * builds read, and the events, which the apps decode by hand.
 */
export function projectContract(contract: string, platform: NativePlatform): string {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- `pnpm openapi:generate` writes this file.
  const document = JSON.parse(contract) as NativeDocument;
  const read = withoutEvents(withoutDeprecated(document));
  return `${JSON.stringify(prepareContract(read, platform), null, 2)}\n`;
}

if (import.meta.main) {
  const [platform, output, whose = "learners"] = process.argv.slice(2);

  if (
    (platform !== "android" && platform !== "apple") ||
    !output ||
    (whose !== "learners" && whose !== "schools")
  ) {
    throw new Error("Usage: node project.mts <android|apple> <output file> [learners|schools]");
  }

  const contract = whose === "schools" ? SCHOOLS_CONTRACT_PATH : CONTRACT_PATH;

  mkdirSync(path.dirname(output), { recursive: true });
  writeFileSync(output, projectContract(readFileSync(contract, "utf8"), platform));
}
