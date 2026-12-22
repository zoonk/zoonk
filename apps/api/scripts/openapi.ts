import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { getSessionCookieName } from "@zoonk/auth/cookies";
import { codeLanguageCatalog } from "@zoonk/core/library/activities/programs/program-languages";
import { createBrandOpenAPIDocument } from "../src/lib/brand-tools/brand-openapi";
import { createCliManifest } from "../src/lib/brand-tools/cli-manifest";
import { createToolsDoc } from "../src/lib/brand-tools/tools-doc";
import { createOpenAPIDocument } from "../src/lib/openapi/create-document";
import { prepareNativeEnums } from "./native-enum-tags";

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

function serializeOpenAPIDocument(platform: keyof typeof OPENAPI_ARTIFACT_PATHS) {
  const document = createOpenAPIDocument({
    cookieName: getSessionCookieName({ secure: true }),
    openapi: "3.0.3",
  });

  prepareNativeEnums(document, platform);
  return `${JSON.stringify(document, null, 2)}\n`;
}

function toJson(value: unknown): string {
  return `${JSON.stringify(value, null, 2)}\n`;
}

/** The companies' API and what's made from it: their docs publish the document, and their CLI reads its commands. */
const BRAND_ARTIFACTS = [
  {
    create: () => toJson(createBrandOpenAPIDocument()),
    path: resolve(import.meta.dirname, "../../brands/public/docs/openapi.json"),
  },
  {
    create: () => toJson(createCliManifest()),
    path: resolve(import.meta.dirname, "../../cli/src/brand-commands.json"),
  },
  {
    create: createToolsDoc,
    path: resolve(import.meta.dirname, "../../brands/public/docs/tools.md"),
  },
];

async function checkArtifact(path: string, expected: string) {
  const current = await readFile(path, "utf8").catch(() => null);

  if (current !== expected) {
    throw new Error(`Generated artifact ${path} is stale. Run pnpm openapi:generate.`);
  }
}

async function main() {
  const catalog = `${JSON.stringify(codeLanguageCatalog(), null, 2)}\n`;

  const artifacts = (["apple", "android"] as const).flatMap((platform) => {
    const path = OPENAPI_ARTIFACT_PATHS[platform];

    return [
      { content: serializeOpenAPIDocument(platform), path },
      { content: catalog, path: CODE_LANGUAGE_CATALOG_PATHS[platform] },
    ];
  });

  const brandArtifacts = BRAND_ARTIFACTS.map(({ create, path }) => ({ content: create(), path }));

  const save = process.argv.includes("--check") ? checkArtifact : writeFile;

  await Promise.all(
    [...artifacts, ...brandArtifacts].map(({ content, path }) => save(path, content)),
  );
}

await main();
