import { execFileSync } from "node:child_process";
import { existsSync, globSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { gzipSync } from "node:zlib";
import {
  siteSheetList as mainList,
  writeSiteSheetSources as writeMainSheet,
} from "../../apps/main/site-sheet.ts";
import {
  sheetLists as schoolsLists,
  writeSiteSheetSources as writeSchoolsSheet,
} from "../../apps/schools/site-sheet.ts";
import {
  siteSheetList as sitesList,
  writeSiteSheetSources as writeSitesSheet,
} from "../../apps/sites/site-sheet.ts";
import { writeKitSources } from "../../packages/ui/src/sheet-sources.ts";
import { restyleProblems } from "./restyle.mts";
import { builtDocumentProblems } from "./styles-built.mts";
import { budgetProblems, scopedSheetProblems, sourceProblems } from "./styles.mts";

const { values } = parseArgs({ options: { built: { type: "string" }, dist: { type: "string" } } });

const root = resolve(import.meta.dirname, "../..");

const cli = join(
  dirname(fileURLToPath(import.meta.resolve("@tailwindcss/cli/package.json"))),
  "dist/index.mjs",
);

const KIT_LIST = "kit.sources.css";

/** Room for the app's whole utilities unminified, which pass the default megabyte. */
const COMPILED_BYTES = 64_000_000;

function compile({ minify, sheet }: { minify: boolean; sheet: string }) {
  return execFileSync(process.execPath, [cli, "-i", sheet, ...(minify ? ["--minify"] : [])], {
    cwd: dirname(sheet),
    maxBuffer: COMPILED_BYTES,
  });
}

function importsTheme(text: string) {
  return /@zoonk\/ui\/styles\/(?:base|globals)\.css/u.test(text);
}

function scans(text: string) {
  return /@source\s/u.test(text);
}

function minified(where: string) {
  return { css: compile({ minify: true, sheet: join(root, where) }).toString(), where };
}

/** A sheet a component imports by itself. Only one that names the theme can use our variants, which have to be compiled. */
function readComponentSheet({ text, where }: { text: string; where: string }) {
  return text.includes("@reference") ? minified(where) : { css: text, where };
}

/** A sheet's text with the sheets beside it that it imports, where a generated `@source` list lives. */
function readSheet(sheet: string) {
  const text = readFileSync(sheet, "utf8").replaceAll(/\/\*[\s\S]*?\*\//gu, "");

  const imported = [...text.matchAll(/@import\s+"(?<path>\.\/[^"]+\.css)"/gu)].map((match) =>
    readFileSync(join(dirname(sheet), match.groups?.path ?? ""), "utf8"),
  );

  return [text, ...imported].join("\n");
}

/** A running `next dev` scans everything through these lists, so they get their text back after the check. */
function restoreAtExit(lists: string[]) {
  const texts = lists.filter((to) => existsSync(to)).map((to) => ({ text: readFileSync(to), to }));

  process.once("exit", () => {
    for (const { text, to } of texts) {
      writeFileSync(to, text);
    }
  });
}

/** A page outside the learner's app blocks on its app's own small sheet and not on the whole utilities; both must agree. */
const SCOPED_SHEETS = [
  { lists: [mainList], write: writeMainSheet },
  { lists: schoolsLists, write: writeSchoolsSheet },
  { lists: [sitesList], write: writeSitesSheet },
];

function checkScopedSheet({ write }: (typeof SCOPED_SHEETS)[number]) {
  const { full, sheet, unscanned, unstyled } = write();
  const [fullName, scopedName] = [relative(root, full), relative(root, sheet)];

  return [
    ...unstyled.map(
      (document) =>
        `${join(fullName.split(sep).slice(0, 2).join(sep), "src/app", document)} draws with no utilities. Import ${fullName} in its layout, or ${scopedName} for a page outside the learner's app.`,
    ),
    ...unscanned.map(
      (name) =>
        `A page of ${scopedName} draws ${name}, whose classes ${fullName} scans from node_modules and it doesn't. Give it the same @source.`,
    ),
    ...scopedSheetProblems({
      full: compile({ minify: false, sheet: full }).toString(),
      fullName,
      scoped: compile({ minify: false, sheet }).toString(),
      scopedName,
    }),
  ];
}

/** The names of the sheets another sheet brings in, which are read there. */
function importedNames(sheets: string[]) {
  return new Set(
    sheets.flatMap((where) =>
      [...readSheet(join(root, where)).matchAll(/@import\s+"(?<path>[^"]+)"/gu)].map((match) =>
        basename(match.groups?.path ?? ""),
      ),
    ),
  );
}

function unstyledAppProblems(styled: Set<string>) {
  return globSync("apps/*/next.config.*", { cwd: root })
    .map((config) => config.split(sep)[1] ?? "")
    .filter((app) => !styled.has(app))
    .map(
      (app) => `${app} needs an app stylesheet importing @zoonk/ui/styles/globals.css or base.css.`,
    );
}

function checkSources() {
  const problems = [];

  const theme = ["base", "globals"]
    .map((name) => readFileSync(join(root, `packages/ui/src/styles/${name}.css`), "utf8"))
    .join("\n");

  if (theme.includes("@source") || !theme.includes("source(none)")) {
    problems.push(
      "The shared theme must use source(none). Each app declares its own Tailwind sources.",
    );
  }

  const kitApps = globSync("apps/*/src/app/globals.css", { cwd: root })
    .filter((where) => readFileSync(join(root, where), "utf8").includes(`./${KIT_LIST}`))
    .map((where) => join(root, dirname(where), "../.."));

  restoreAtExit([
    ...SCOPED_SHEETS.flatMap(({ lists }) => lists),
    ...kitApps.map((app) => join(app, "src/app", KIT_LIST)),
  ]);

  kitApps.forEach((app) => writeKitSources({ app }));
  problems.push(...SCOPED_SHEETS.flatMap((sheet) => checkScopedSheet(sheet)));

  const apps = new Set<string>();
  const drawn: { css: string; where: string }[] = [];
  const sheets = globSync(["apps/*/src/**/*.css", "packages/*/src/**/*.css"], { cwd: root });

  // The theme with nothing to scan generates no classes: the sheet every page of an app blocks on, beside the one that holds its classes.
  const bases = sheets.filter((where) => {
    const text = readSheet(join(root, where));
    return importsTheme(text) && !scans(text);
  });

  const imported = importedNames(sheets);

  for (const where of sheets) {
    const text = readSheet(join(root, where));
    const [folder, app] = where.split(sep);

    const entry = scans(text) && (importsTheme(text) || /@tailwind\s+utilities/u.test(text));

    problems.push(...sourceProblems({ entry, text, where }));

    if (entry && folder === "apps" && app) {
      apps.add(app);

      const beside = bases.filter((base) => base.startsWith(join(folder, app) + sep));
      const compiled = [where, ...beside].map((sheet) => minified(sheet));
      const bytes = compiled.reduce((sum, { css }) => sum + gzipSync(css).length, 0);
      const withBase = beside.length > 0 ? ` with ${beside.join(", ")}` : "";
      process.stdout.write(`${where} — ${bytes} bytes gzipped${withBase}\n`);
      problems.push(...budgetProblems({ app, css: bytes, fonts: [], where }));
      drawn.push(...compiled);
    } else if (!bases.includes(where) && !imported.has(basename(where))) {
      drawn.push(readComponentSheet({ text, where }));
    }
  }

  problems.push(...restyleProblems(drawn), ...unstyledAppProblems(apps));

  return problems;
}

const problems = values.built
  ? builtDocumentProblems({
      app: values.built,
      dist: values.dist ?? join(root, "apps", values.built, ".next"),
    })
  : checkSources();

if (problems.length > 0) {
  process.stderr.write(`${problems.slice(0, 10).join("\n")}\n`);
  process.exitCode = 1;
}
