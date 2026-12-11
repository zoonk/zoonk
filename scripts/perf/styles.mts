import { execFile } from "node:child_process";
import { readFile, readdir } from "node:fs/promises";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { gzipSync } from "node:zlib";

export const ROOT = resolve(import.meta.dirname, "../..");

/**
 * The most CSS any page may block on, gzipped, font faces included. On a phone on slow 4G (1.6 Mbps)
 * each 10 KB holds the first paint about 50 ms; 55 KB leaves the lesson page, the largest at about
 * 50 KB, room to grow, and fails a page that blocks on every screen's styles (about 72 KB in Main).
 */
export const BLOCKING_CSS_BUDGET = 55_000;

/** One font file, the text face's Latin subset (about 29 KB): the others load when a page draws their letters. */
export const PRELOADED_FONTS_BUDGET = { bytes: 32_000, files: 1 };

/** Tools no learner opens: their sheets can hold every screen's styles. */
export const UNBUDGETED_APPS = new Map([
  ["admin", "staff use it on desktops"],
  ["playground", "a design tool for the team"],
]);

const TAILWIND_CLI = join(
  dirname(fileURLToPath(import.meta.resolve("@tailwindcss/cli/package.json"))),
  "dist/index.mjs",
);

const run = promisify(execFile);

export function gzipBytes(text: string | Buffer) {
  return gzipSync(text).length;
}

export function kilobytes(bytes: number) {
  return `${(bytes / 1000).toFixed(1)} KB`;
}

/** The Next apps in the repository, each by its folder name. */
export async function nextApps(): Promise<string[]> {
  const apps = await readdir(join(ROOT, "apps"), { withFileTypes: true });
  const names = apps.filter((entry) => entry.isDirectory()).map((entry) => entry.name);

  const found = await Promise.all(
    names.map(async (name) => {
      const files = await readdir(join(ROOT, "apps", name));
      return files.some((file) => file.startsWith("next.config.")) ? name : null;
    }),
  );

  return found.filter((name) => name !== null);
}

/** Compiles a Tailwind entry the way the app's build does, minified. */
export async function compileSheet({ entry, out }: { entry: string; out: string }) {
  await run(process.execPath, [TAILWIND_CLI, "-i", entry, "-o", out, "--minify"], {
    cwd: dirname(entry),
  });

  return readFile(out, "utf8");
}

function unescape(name: string) {
  return name.replaceAll(/\\(?<char>.)/gu, "$<char>");
}

type Rule = { context: string; selector: string };

/** The style rules of a minified sheet in order, each with the at-rules around it. */
function sheetRules(css: string): Rule[] {
  const rules: Rule[] = [];
  const context: string[] = [];
  let prelude = "";
  let index = 0;

  while (index < css.length) {
    const char = css[index];

    if (char === "{" && prelude.trimStart().startsWith("@")) {
      context.push(prelude.trim());
      prelude = "";
    } else if (char === "{") {
      rules.push({ context: context.join(" "), selector: prelude.trim() });
      prelude = "";
      index = css.indexOf("}", index);
    } else if (char === "}") {
      context.pop();
      prelude = "";
    } else if (char === ";" && prelude.trimStart().startsWith("@")) {
      prelude = "";
    } else {
      prelude += char;
    }

    index += 1;
  }

  return rules;
}

/** A selector list's own selectors, split at its top-level commas only. */
function selectorList(selector: string) {
  const parts: string[] = [];
  let depth = 0;
  let current = "";

  for (const char of selector) {
    depth += char === "(" || char === "[" ? 1 : 0;
    depth -= char === ")" || char === "]" ? 1 : 0;

    if (char === "," && depth === 0) {
      parts.push(current);
      current = "";
    } else {
      current += char;
    }
  }

  return [...parts, current];
}

/** The classes a sheet's rules style, unescaped: a class only named inside another rule's selector, such as a `group`, isn't one. */
export function sheetClasses(css: string): Set<string> {
  const names = sheetRules(css)
    .flatMap((rule) => selectorList(rule.selector))
    .map((selector) => /^\.(?<name>-?(?:\\.|[\w-])+)/u.exec(selector.trim())?.groups?.name)
    .filter((name) => name !== undefined)
    .map((name) => unescape(name));

  return new Set(names);
}

/** Each selector with the at-rules around it, in order: minifying merges neighboring rules that declare the same thing, so a merged list counts as its selectors. */
function selectorEntries(css: string) {
  return sheetRules(css).flatMap((rule) =>
    selectorList(rule.selector).map((selector) => `${rule.context}|${selector.trim()}`),
  );
}

/**
 * The rules of a page's sheet that the full sheet lacks or holds in another order. A page's sheet
 * must be an ordered slice of the full sheet, so where both apply each rule wins as in the full
 * sheet alone. The theme's variables and Tailwind's property fallbacks are one rule each, so they
 * differ by content, never by place.
 */
export function outOfOrder({ part, whole }: { part: string; whole: string }): string[] {
  const positions = new Map<string, number[]>();

  selectorEntries(whole).forEach((key, index) => {
    positions.set(key, [...(positions.get(key) ?? []), index]);
  });

  let last = -1;

  return selectorEntries(part).flatMap((key) => {
    const next = positions.get(key)?.find((at) => at >= last);

    if (next === undefined) {
      return [key.slice(key.indexOf("|") + 1)];
    }

    last = next;
    return [];
  });
}

/** Each `@source` an app's stylesheets scan that reaches into another app's folder. */
export async function foreignSources(app: string): Promise<string[]> {
  const appDir = join(ROOT, "apps", app);
  const files = await readdir(join(appDir, "src"), { recursive: true });

  const sheets = files
    .filter((file) => file.endsWith(".css"))
    .map((file) => join(appDir, "src", file));

  const problems = await Promise.all(
    sheets.map(async (sheet) => {
      const text = await readFile(sheet, "utf8");
      const sources = [...text.matchAll(/@source\s+(?:not\s+)?"(?<path>[^"]+)"/gu)];

      return sources
        .map((match) => resolve(dirname(sheet), match.groups?.path ?? ""))
        .filter((path) => {
          const within = relative(join(ROOT, "apps"), path);
          return !within.startsWith("..") && within.split(sep)[0] !== app;
        })
        .map(
          (path) => `${relative(ROOT, sheet)} scans ${relative(ROOT, path)}, another app's files`,
        );
    }),
  );

  return problems.flat();
}

const SHARED_THEME_IMPORT = '@import "@zoonk/ui/styles/globals.css"';

async function workspaceSheets() {
  const workspaces = await Promise.all(
    ["apps", "packages"].map(async (group) => {
      const names = await readdir(join(ROOT, group));
      return names.map((name) => join(ROOT, group, name, "src"));
    }),
  );

  const sheets = await Promise.all(
    workspaces.flat().map(async (src) => {
      const files = await readdir(src, { recursive: true }).catch(() => []);
      return files.filter((file) => file.endsWith(".css")).map((file) => join(src, file));
    }),
  );

  return sheets.flat();
}

/**
 * Each stylesheet that imports the shared theme but scans no files, so it draws without any
 * utility: the theme scans nothing, and each entry lists its own folder and the packages it renders.
 * A sheet another sheet imports, such as Main's theme, gets its sources from that one.
 */
export async function unscannedSheets(): Promise<string[]> {
  const sheets = await workspaceSheets();

  const texts = new Map(
    await Promise.all(sheets.map(async (sheet) => [sheet, await readFile(sheet, "utf8")] as const)),
  );

  const imported = new Set(
    [...texts].flatMap(([sheet, text]) =>
      [...text.matchAll(/@import\s+"(?<path>\.[^"]+)"/gu)].map((match) =>
        resolve(dirname(sheet), match.groups?.path ?? ""),
      ),
    ),
  );

  return [...texts]
    .filter(
      ([sheet, text]) =>
        text.includes(SHARED_THEME_IMPORT) && !text.includes("@source") && !imported.has(sheet),
    )
    .map(
      ([sheet]) =>
        `${relative(ROOT, sheet)} imports the shared theme but scans no files, so it has no utilities: add @source lines for its own folder and the packages it renders.`,
    );
}
