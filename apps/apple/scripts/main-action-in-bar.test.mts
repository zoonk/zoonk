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
  /(?:\.bottom(?:Bar|SafeAreaBar)|\.pinnedStart|(?:^|[^.\w])MaterialBox)\s*(?:\([^{}]*\))?\s*$|\b(?:actions|bar|buttons|footer):\s*$/u;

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

      openers.push(opener);
    }
  }

  return openers;
}

/** The lines that draw a main action straight among a page's content. A helper's is its caller's to place. */
function mainActionsInPage(source: string): number[] {
  const code = codeOnly(source);
  const lines = source.split("\n");

  return [...code.matchAll(MAIN_ACTION)].flatMap((match) => {
    const openers = openersAround(code, match.index);
    const line = code.slice(0, match.index).split("\n").length;

    return openers.some((opener) => LAYOUT.test(opener)) &&
      !openers.some((opener) => HOLDS_ACTIONS.test(opener)) &&
      !IN_PAGE.test(lines[line - 2] ?? "")
      ? [line]
      : [];
  });
}

const BUTTON = 'Button("Save") { save() }\n.buttonStyle(.mainAction)';

describe("a screen's main action", () => {
  it("is pinned in the bottom bar, never among the page's content", () => {
    const loose = globSync("**/*.swift", { cwd: SOURCES })
      .filter((file) => !file.startsWith(NOT_SCREENS))
      .flatMap((file) =>
        mainActionsInPage(readFileSync(path.join(SOURCES, file), "utf8")).map(
          (line) => `${file}:${line}`,
        ),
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
  ])("is found among a page's content", (source) => {
    expect(mainActionsInPage(source)).toHaveLength(1);
  });

  it.each([
    `var body: some View { ZoonkList { Section { Text("x") } }.bottomBar(note: note) { VStack {\n${BUTTON} } } }`,
    `private var save: some View {\n${BUTTON} }`,
    `var body: some View { DetailsSheet { Section { Text("x") } } footer: {\n${BUTTON} } }`,
    'var body: some View { HStack { Button("Save") { save() }\n// main-action-in-page -- The field\'s own Save.\n.buttonStyle(.mainAction) } }',
  ])("is left alone where a bar or a caller places it", (source) => {
    expect(mainActionsInPage(source)).toStrictEqual([]);
  });
});
