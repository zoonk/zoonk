import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { getSessionCookieName } from "@zoonk/auth/cookies";
import { codeLanguageCatalog } from "@zoonk/core/library/activities/programs/program-languages";
import { CONTRACT_PATH, SCHOOLS_CONTRACT_PATH, projectContract } from "../contract/project.mts";
import { createOpenAPIDocument } from "../src/lib/openapi/create-document";
import { createCompanyOpenAPIDocument } from "./brand-tools/brand-openapi";
import { createCliManifest } from "./brand-tools/cli-manifest";
import { createToolsDoc } from "./brand-tools/tools-doc";
import { createSchoolsOpenAPIDocument } from "./schools-contract/create-schools-document";

const CODE_LANGUAGE_CATALOG_PATHS = [
  resolve(import.meta.dirname, "../../android/api/code-languages.json"),
  resolve(import.meta.dirname, "../../apple/ZoonkCore/Sources/ZoonkWire/code-languages.json"),
];

function toJson(value: unknown): string {
  return `${JSON.stringify(value, null, 2)}\n`;
}

const APPS = resolve(import.meta.dirname, "../..");

/** Each product's API and what's made from it: its docs publish the document, and the command line reads its commands. */
const COMPANY_ARTIFACTS = [
  { group: "brand", product: "brands" } as const,
  { group: "team", product: "teams" } as const,
].flatMap(({ group, product }) => [
  {
    create: () => toJson(createCompanyOpenAPIDocument(product)),
    path: resolve(APPS, product, "public/docs/openapi.json"),
  },
  {
    create: () => toJson(createCliManifest(product)),
    path: resolve(APPS, `cli/src/${group}-commands.json`),
  },
  { create: () => createToolsDoc(product), path: resolve(APPS, product, "public/docs/tools.md") },
]);

async function checkArtifact(path: string, expected: string) {
  const current = await readFile(path, "utf8").catch(() => null);

  if (current !== expected) {
    throw new Error(`Generated artifact ${path} is stale. Run pnpm openapi:generate.`);
  }
}

async function main() {
  const document = createOpenAPIDocument({
    cookieName: getSessionCookieName({ secure: true }),
    openapi: "3.0.3",
  });

  const contract = `${JSON.stringify(document, null, 2)}\n`;
  const catalog = `${JSON.stringify(codeLanguageCatalog(), null, 2)}\n`;

  const schools = toJson(createSchoolsOpenAPIDocument());

  // A schema a native client can't be generated from fails here, not in the next native build.
  for (const made of [contract, schools]) {
    projectContract(made, "apple");
    projectContract(made, "android");
  }

  const artifacts = [
    { content: contract, path: CONTRACT_PATH },
    { content: schools, path: SCHOOLS_CONTRACT_PATH },
    ...CODE_LANGUAGE_CATALOG_PATHS.map((path) => ({ content: catalog, path })),
  ];

  const companyArtifacts = COMPANY_ARTIFACTS.map(({ create, path }) => ({
    content: create(),
    path,
  }));

  const save = process.argv.includes("--check") ? checkArtifact : writeFile;

  await Promise.all(
    [...artifacts, ...companyArtifacts].map(({ content, path }) => save(path, content)),
  );
}

await main();
