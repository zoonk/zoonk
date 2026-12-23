import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { getSessionCookieName } from "@zoonk/auth/cookies";
import { codeLanguageCatalog } from "@zoonk/core/library/activities/programs/program-languages";
import { CONTRACT_PATH, projectContract } from "../contract/project.mts";
import { createOpenAPIDocument } from "../src/lib/openapi/create-document";

const CODE_LANGUAGE_CATALOG_PATHS = [
  resolve(import.meta.dirname, "../../android/api/code-languages.json"),
  resolve(import.meta.dirname, "../../apple/ZoonkCore/Sources/ZoonkWire/code-languages.json"),
];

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

  // A schema a native client can't be generated from fails here, not in the next native build.
  projectContract(contract, "apple");
  projectContract(contract, "android");

  const artifacts = [
    { content: contract, path: CONTRACT_PATH },
    ...CODE_LANGUAGE_CATALOG_PATHS.map((path) => ({ content: catalog, path })),
  ];

  const save = process.argv.includes("--check") ? checkArtifact : writeFile;
  await Promise.all(artifacts.map(({ content, path }) => save(path, content)));
}

await main();
