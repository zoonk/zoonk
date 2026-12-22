import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { getSessionCookieName } from "@zoonk/auth/cookies";
import { codeLanguageCatalog } from "@zoonk/core/library/activities/programs/program-languages";
import { withoutDeprecated, withoutEvents } from "../../../scripts/deploy/contract-parts.mts";
import { createOpenAPIDocument } from "../src/lib/openapi/create-document";
import { prepareNativeEnums } from "./native-enum-tags";

/**
 * Everything the API answers and sends, `deprecated` parts and events included. `store-contract.mts`
 * compares it with what each app in a store reads.
 */
const FULL_CONTRACT_PATH = resolve(import.meta.dirname, "../openapi.json");

/** The native clients generate their API code from these copies of the contract. */
const OPENAPI_ARTIFACT_PATHS = {
  android: resolve(import.meta.dirname, "../../android/api/openapi.json"),
  apple: resolve(import.meta.dirname, "../../apple/ZoonkAPI/Sources/ZoonkAPI/openapi.json"),
};

const CODE_LANGUAGE_CATALOG_PATHS = {
  android: resolve(import.meta.dirname, "../../android/api/code-languages.json"),
  apple: resolve(
    import.meta.dirname,
    "../../apple/ZoonkCore/Sources/ZoonkWire/code-languages.json",
  ),
};

const contract = createOpenAPIDocument({
  cookieName: getSessionCookieName({ secure: true }),
  openapi: "3.0.3",
});

function serializeContract(document: object, platform: keyof typeof OPENAPI_ARTIFACT_PATHS) {
  const prepared = structuredClone(document);
  prepareNativeEnums(prepared, platform);
  return `${JSON.stringify(prepared, null, 2)}\n`;
}

async function checkArtifact(path: string, expected: string) {
  const current = await readFile(path, "utf8").catch(() => null);

  if (current !== expected) {
    throw new Error(`Generated artifact ${path} is stale. Run pnpm openapi:generate.`);
  }
}

async function main() {
  const catalog = `${JSON.stringify(codeLanguageCatalog(), null, 2)}\n`;

  const appContract = withoutEvents(withoutDeprecated(contract));

  const artifacts = [
    // Prepared as Android's, so it names and shapes things as the contracts in older releases do.
    { content: serializeContract(contract, "android"), path: FULL_CONTRACT_PATH },
    ...(["apple", "android"] as const).flatMap((platform) => [
      { content: serializeContract(appContract, platform), path: OPENAPI_ARTIFACT_PATHS[platform] },
      { content: catalog, path: CODE_LANGUAGE_CATALOG_PATHS[platform] },
    ]),
  ];

  const save = process.argv.includes("--check") ? checkArtifact : writeFile;
  await Promise.all(artifacts.map(({ content, path }) => save(path, content)));
}

await main();
