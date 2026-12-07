import assert from "node:assert/strict";
import { glob, readFile } from "node:fs/promises";
import path from "node:path";
import { describe, it } from "vitest";

/**
 * A JVM test finds the app's own text with `appString(R.string.…)` or `appPlural(R.plurals.…)`, never with its
 * English, so the suites pass in every shipped language (`-Pzoonk.locale=<code>`). A literal the test file or one of
 * its module's fixture files (no `@Test`) also hands the screen, such as a fixture's answer or a label the test draws,
 * is the test's own text and stays.
 */
const ROOT = path.join(import.meta.dirname, "..");

const CALLS =
  "tap|onNodeWithText|onAllNodesWithText|hasText|onNodeWithContentDescription|onAllNodesWithContentDescription|hasContentDescription|onNodeSaying|onAllNodesSaying|hasSaying";

const LITERAL = String.raw`"(?<literal>(?:[^"\\]|\\.)*)"`;
const LOOKUP = new RegExp(String.raw`\b(?:${CALLS})\(\s*${LITERAL}`, "gu");

const CONSTANT = new RegExp(
  String.raw`\bval (?<name>\w+)\s*(?::\s*String)?\s*=\s*${LITERAL}`,
  "gu",
);

const SKIPPED_FOLDERS = new Set(["node_modules", "build", ".gradle", ".kotlin"]);

const ESCAPE = /\\(?<character>.)/gu;

/** Each literal a lookup finds, given in place or through a constant, with where it is. */
function lookupsIn(source: string) {
  const constants = [...source.matchAll(CONSTANT)].filter((match) =>
    new RegExp(String.raw`\b(?:${CALLS})\([^)]*\b${match.groups?.name ?? ""}\b`, "u").test(source),
  );

  return [...source.matchAll(LOOKUP), ...constants].map((match) => ({
    index: match.index,
    literal: match.groups?.literal ?? "",
    text: match[0],
  }));
}

/** What a file shows besides its lookups: the text it hands the screen. */
function restOf(source: string): string {
  return lookupsIn(source).reduce((text, lookup) => text.replace(lookup.text, ""), source);
}

function moduleOf(file: string): string {
  return file.split("/src/")[0] ?? file;
}

function unescape(text: string): string {
  return text.replaceAll(ESCAPE, (_, character: string) => (character === "n" ? "\n" : character));
}

function unquote(text: string): string {
  const trimmed = text.trim();

  return trimmed.length >= 2 && trimmed.startsWith('"') && trimmed.endsWith('"')
    ? trimmed.slice(1, -1)
    : trimmed;
}

async function englishStrings(): Promise<Map<string, string>> {
  const files = await Array.fromAsync(
    glob("core/resources/src/main/res/values/strings*.xml", { cwd: ROOT }),
  );

  const contents = await Promise.all(files.map((file) => readFile(path.join(ROOT, file), "utf8")));
  const byText = new Map<string, string>();

  for (const content of contents) {
    for (const match of content.matchAll(
      /<string name="(?<name>\w+)"[^>]*>(?<body>[\s\S]*?)<\/string>/gu,
    )) {
      const { body = "", name = "" } = match.groups ?? {};
      const text = unescape(unquote(body.replaceAll(/<[^>]+>/gu, "")));

      if (!text.includes("%") && !byText.has(text)) {
        byText.set(text, name);
      }
    }
  }

  return byText;
}

async function testSources(): Promise<{ file: string; source: string }[]> {
  const files = await Array.fromAsync(
    glob("**/src/test*/**/*.kt", {
      cwd: ROOT,
      exclude: (file) => SKIPPED_FOLDERS.has(path.basename(file)),
    }),
  );

  return Promise.all(
    files
      .toSorted()
      .map(async (file) => ({ file, source: await readFile(path.join(ROOT, file), "utf8") })),
  );
}

async function englishLookups(): Promise<string[]> {
  const strings = await englishStrings();
  const sources = await testSources();

  const fixtures = new Map<string, string[]>();

  for (const fixture of sources.filter(({ source }) => !source.includes("@Test"))) {
    const owner = moduleOf(fixture.file);
    fixtures.set(owner, [...(fixtures.get(owner) ?? []), restOf(fixture.source)]);
  }

  const found = sources.map(({ file, source }) =>
    lookupsIn(source).flatMap(({ index, literal, text }) => {
      const name = strings.get(unescape(literal));

      const handedToTheScreen = [restOf(source), ...(fixtures.get(moduleOf(file)) ?? [])].some(
        (rest) => rest.includes(`"${literal}"`),
      );

      if (!name || handedToTheScreen) {
        return [];
      }

      const line = source.slice(0, index).split("\n").length;
      return [`${file}:${line} ${text}: appString(R.string.${name})`];
    }),
  );

  return found.flat();
}

/** A bare `RuntimeEnvironment.setQualifiers` resets the locale to English; `setWindowQualifiers` keeps it. */
async function localeResets(): Promise<string[]> {
  const sources = await testSources();

  return sources
    .filter(({ file }) => !file.endsWith("/WindowQualifiers.kt"))
    .flatMap(({ file, source }) =>
      [...source.matchAll(/RuntimeEnvironment\.setQualifiers\((?!"\+)/gu)].map(
        (match) =>
          `${file}:${source.slice(0, match.index).split("\n").length}: setWindowQualifiers(…)`,
      ),
    );
}

describe("Android tests", () => {
  it("find the app's own text by its resource, so they pass in every language", async () => {
    assert.deepEqual(await englishLookups(), []);
  });

  it("change the window without resetting the locale they run in", async () => {
    assert.deepEqual(await localeResets(), []);
  });
});
