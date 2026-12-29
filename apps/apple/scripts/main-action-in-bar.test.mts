import { globSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { codeOnly } from "./request-owners.mts";

const SOURCES = path.join(import.meta.dirname, "../Zoonk");

/** Its galleries and fixtures draw pieces, not screens. */
const NOT_SCREENS = "Testing/";

/** Lays out what's inside it, so a button there sits among the page's content. */
const LAYOUT =
  /(?:^|[^.\w])(?:Form|Grid|HStack|LazyVStack|List|ScrollView|Section|VStack|ZoonkList|ZStack)\s*(?:\([^{}]*\))?\s*$/u;

/** The page's bar, or a piece that puts what it's given in one or beside its own field. */
const HOLDS_ACTIONS =
  /(?:\.bottom(?:Bar|SafeAreaBar)|\.pinnedStart|(?:^|[^.\w])(?:MaterialBox|PracticeActionRow))\s*(?:\([^{}]*\))?\s*$|\b(?:actions|bar|buttons|footer):\s*$/u;

const LABELED = /^\s*\w+:\s*$/u;

const DECLARES = /\b(?:class|enum|extension|func|init|struct)\b|\bvar\s+\w+\s*:/u;

const MAIN_ACTION = /\.buttonStyle\([^\n]*\.mainAction\b(?!\.(?:icon|round))/gu;

/** On the line over the button's style, with why it belongs to a part of the page. */
const IN_PAGE = /\/\/ main-action-in-page -- \S/u;

/** What opens each brace around `at`, from the innermost out to the property or function it's in. */
function openersAround(code: string, at: number): string[] {
  const openers: string[] = [];
  let depth = 0;

  for (let index = at - 1; index >= 0; index -= 1) {
    if (code[index] === "}") {
      depth += 1;
    } else if (code[index] === "{" && depth > 0) {
      depth -= 1;
    } else if (code[index] === "{") {
      const before = Math.max(code.lastIndexOf("{", index - 1), code.lastIndexOf("}", index - 1));
      const opener = code.slice(before + 1, index);

      if (DECLARES.test(opener)) {
        return openers;
      }

      // A section's `footer:` is among the page's content; a sheet's is its bar.
      const isSection =
        LABELED.test(opener) && /\bSection\s*(?:\([^{}]*\))?\s*$/u.test(callBefore(code, before));

      openers.push(isSection ? "Section" : opener);
    }
  }

  return openers;
}

/** What a labeled closure's own call opened with, back past the closures between them. */
function callBefore(code: string, end: number): string {
  let close = end;

  while (code[close] === "}") {
    let depth = 0;
    let open = close;

    for (; open >= 0; open -= 1) {
      depth += code[open] === "}" ? 1 : 0;
      depth -= code[open] === "{" ? 1 : 0;

      if (depth === 0) {
        break;
      }
    }

    const before = Math.max(code.lastIndexOf("{", open - 1), code.lastIndexOf("}", open - 1));
    const opener = code.slice(before + 1, open);

    if (!LABELED.test(opener)) {
      return opener;
    }

    close = before;
  }

  return "";
}

/** The property a main action is drawn in, for the page that uses it to place. */
function helperAround(code: string, at: number): string | null {
  const declared = [...code.slice(0, at).matchAll(/\bvar\s+(?<name>\w+)\s*:\s*some\s+View\s*\{/gu)];
  return declared.at(-1)?.groups?.name ?? null;
}

function viewAround(code: string, at: number): string | null {
  const declared = [...code.slice(0, at).matchAll(/\bstruct\s+(?<name>\w+)[^{]*:\s*View\b/gu)];
  return declared.at(-1)?.groups?.name ?? null;
}

const isHeld = (openers: string[]) => openers.some((opener) => HOLDS_ACTIONS.test(opener));

/** What opens each brace around every place `name` is drawn. */
const usesOf = (name: string, codes: string[], ending: string) =>
  codes.flatMap((code) =>
    [...code.matchAll(new RegExp(`(?<![.\\w])${name}\\b${ending}`, "gu"))].map((use) =>
      openersAround(code, use.index),
    ),
  );

const isInPage = (openers: string[]) =>
  openers.some((opener) => LAYOUT.test(opener)) && !isHeld(openers);

/**
 * The lines that draw a main action straight among a page's content, itself or through a property of
 * its own. One in a property or a view that only a bar draws is in the bar, whatever else it holds;
 * any other view of its own is its caller's to place.
 */
function mainActionsInPage(source: string, app: string[] = []): number[] {
  const code = codeOnly(source);
  const lines = source.split("\n");

  return [...code.matchAll(MAIN_ACTION)].flatMap((match) => {
    const own = openersAround(code, match.index);
    const property = helperAround(code, match.index);
    const isProperty = property !== null && property !== "body";
    const view = viewAround(code, match.index) ?? "";

    const uses = isProperty
      ? usesOf(property, [code], String.raw`(?!\s*[:(=])`)
      : usesOf(view, app, String.raw`\s*\(`);

    const isInBar = uses.length > 0 && uses.every((openers) => isHeld(openers));

    const isPlacedInPage =
      isProperty && own.length === 0 && uses.some((openers) => isInPage(openers));

    const line = code.slice(0, match.index).split("\n").length;
    const isExcused = IN_PAGE.test(lines[line - 2] ?? "");

    return !isInBar && !isExcused && (isInPage(own) || isPlacedInPage) ? [line] : [];
  });
}

const BUTTON = 'Button("Save") { save() }\n.buttonStyle(.mainAction)';

describe("a screen's main action", () => {
  it("is pinned in the bottom bar, never among the page's content", () => {
    const sources = globSync("**/*.swift", { cwd: SOURCES })
      .filter((file) => !file.startsWith(NOT_SCREENS))
      .map((file) => ({ file, source: readFileSync(path.join(SOURCES, file), "utf8") }));

    const app = sources.map(({ source }) => codeOnly(source));

    const loose = sources
      .flatMap(({ file, source }) =>
        mainActionsInPage(source, app).map((line) => `${file}:${line}`),
      )
      .toSorted();

    expect(
      loose,
      "A screen's main action goes in `.bottomBar { }`, with the other action before it as `.quietAction()` (zoonk-design's craft.md, R2). One that belongs to a part of the page, such as a field's own Save, says so on the line over its style: `// main-action-in-page -- <why>`",
    ).toStrictEqual([]);
  });

  it.each([
    `var body: some View { ScrollView { VStack(spacing: 8) { Text("x")\n${BUTTON} } } }`,
    `var body: some View { ZoonkList { if changed { Section {\n${BUTTON} } } } }`,
    `var body: some View { ScrollView { VStack { save } } }\nprivate var save: some View {\n${BUTTON} }`,
    `var body: some View { List { Section { Text("x") } footer: {\n${BUTTON} } } }`,
  ])("is found among a page's content", (source) => {
    expect(mainActionsInPage(source)).toHaveLength(1);
  });

  it.each([
    `var body: some View { ZoonkList { Section { Text("x") } }.bottomBar(note: note) { VStack {\n${BUTTON} } } }`,
    `var body: some View { ScrollView { Text("x") }.bottomBar { save } }\nprivate var save: some View {\n${BUTTON} }`,
    `var body: some View { ScrollView { Text("x") }.bottomBar { if open { save } } }\nprivate var save: some View { VStack { Text("y")\n${BUTTON} } }`,
    `var body: some View { DetailsSheet { Section { Text("x") } } footer: {\n${BUTTON} } }`,
    'var body: some View { HStack { Button("Save") { save() }\n// main-action-in-page -- The field\'s own Save.\n.buttonStyle(.mainAction) } }',
  ])("is left alone where a bar or a caller places it", (source) => {
    expect(mainActionsInPage(source)).toStrictEqual([]);
  });

  it("follows a view of its own to where the page draws it", () => {
    const view = `struct Save: View { var body: some View { VStack { Text("y")\n${BUTTON} } } }`;
    const inBar = "struct Page: View { var body: some View { List { }.bottomBar { Save() } } }";
    const inPage = "struct Page: View { var body: some View { List { Save() } } }";

    expect(mainActionsInPage(view, [inBar])).toStrictEqual([]);
    expect(mainActionsInPage(view, [inBar, inPage])).toHaveLength(1);
  });
});
