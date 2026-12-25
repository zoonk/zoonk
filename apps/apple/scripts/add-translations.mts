import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import {
  cpSync,
  existsSync,
  globSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import { generateTranslations, reportMissing } from "../../../packages/i18n/src/native/generate.ts";

const run = promisify(execFile);
const repository = path.resolve(import.meta.dirname, "../../..");

const INPUTS = [
  "{apps,packages}/*/messages/*.po",
  "apps/apple/{Zoonk,ZoonkSchool}/Resources/Localization/*.xcstrings",
  "apps/apple/scripts/add-translations.mts",
  "packages/i18n/{package.json,src/{native,translations}/*.ts}",
  "packages/utils/src/locale.ts",
  "pnpm-workspace.yaml",
];

function buildSetting(name: string) {
  const value = process.env[name];

  if (!value) {
    throw new Error(`Xcode runs this as a build phase, which sets ${name}.`);
  }

  return value;
}

function inputHash() {
  const hash = createHash("sha256");

  for (const file of globSync(INPUTS, { cwd: repository }).toSorted()) {
    hash.update(`${file}\0`).update(readFileSync(path.join(repository, file)));
  }

  return hash.digest("hex");
}

const resources = path.join(
  buildSetting("TARGET_BUILD_DIR"),
  buildSetting("UNLOCALIZED_RESOURCES_FOLDER_PATH"),
);

const directory = path.join(buildSetting("DERIVED_FILE_DIR"), "translations");
const catalogs = path.join(directory, "catalogs");
const tables = path.join(directory, "tables");
const stamp = path.join(directory, "inputs.sha256");
const hash = inputHash();

const isCurrent =
  existsSync(stamp) &&
  readFileSync(stamp, "utf8") === hash &&
  readdirSync(tables).every((language) => existsSync(path.join(resources, language)));

if (!isCurrent) {
  const { files, languages, missing } = await generateTranslations(
    "apple",
    buildSetting("TARGET_NAME") === "ZoonkSchool" ? "schools" : "learners",
  );

  reportMissing({ missing, strict: buildSetting("CONFIGURATION") !== "Debug" });
  rmSync(directory, { force: true, recursive: true });
  mkdirSync(catalogs, { recursive: true });
  mkdirSync(tables, { recursive: true });

  await Promise.all(
    files.map(async ({ content, path: name }) => {
      const catalog = path.join(catalogs, name);
      writeFileSync(catalog, content);

      // Xcode puts its tools on a build phase's path. Looking this one up with `xcrun` for each file
      // took a CI runner 35 seconds.
      await run("xcstringstool", [
        "compile",
        catalog,
        "--output-directory",
        tables,
        "--serialization-format",
        "binary",
        ...languages.flatMap((language) => ["--language", language]),
      ]);
    }),
  );

  // The phase declares these folders as its outputs, so Xcode signs the app again when only a translation changed.
  // Nothing else puts files in these languages' folders, so replacing each one drops a table the app no longer has.
  for (const language of readdirSync(tables)) {
    rmSync(path.join(resources, language), { force: true, recursive: true });
    cpSync(path.join(tables, language), path.join(resources, language), { recursive: true });
  }

  writeFileSync(stamp, hash);
}
