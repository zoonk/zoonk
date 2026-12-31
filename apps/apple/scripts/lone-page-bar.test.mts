import { globSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { codeOnly } from "./request-owners.mts";

const SOURCES = path.join(import.meta.dirname, "../Zoonk");

const CLOSES: Record<string, string> = { "(": ")", "{": "}" };

/** Where the group opening at `at` ends. */
function endOfGroup(code: string, at: number): number {
  const open = code[at] ?? "";
  const close = CLOSES[open];
  let depth = 0;

  for (let index = at; index < code.length; index += 1) {
    depth += code[index] === open ? 1 : 0;
    depth -= code[index] === close ? 1 : 0;

    if (depth === 0) {
      return index + 1;
    }
  }

  return code.length;
}

/** The modifiers chained after `at`, in order. */
function modifiersAfter(code: string, at: number): string[] {
  const names: string[] = [];
  let index = at;

  for (;;) {
    const next = /^\s*\.(?<name>\w+)/u.exec(code.slice(index));

    if (!next?.groups?.name) {
      return names;
    }

    names.push(next.groups.name);
    index += next[0].length;

    for (let group = /^\s*[({]/u.exec(code.slice(index)); group;) {
      index = endOfGroup(code, index + group[0].length - 1);
      group = /^\s*[({]/u.exec(code.slice(index));
    }
  }
}

/** The lines where a page keeps to one side of iPhone Duo's hinge and leaves its bar behind. */
function barsLeftBehind(source: string): number[] {
  const code = codeOnly(source);

  return [...code.matchAll(/\.lonePage\(\)/gu)].flatMap((match) =>
    modifiersAfter(code, match.index + match[0].length).includes("bottomBar")
      ? [code.slice(0, match.index).split("\n").length]
      : [],
  );
}

describe("a page on one side of iPhone Duo's hinge", () => {
  it("takes its bottom bar with it", () => {
    const left = globSync("**/*.swift", { cwd: SOURCES })
      .flatMap((file) =>
        barsLeftBehind(readFileSync(path.join(SOURCES, file), "utf8")).map(
          (line) => `${file}:${line}`,
        ),
      )
      .toSorted();

    expect(
      left,
      "Put `.lonePage()` after `.bottomBar { }`. Before it, an open iPhone Duo draws the buttons across both pages, and half folded on the page opposite what they act on.",
    ).toStrictEqual([]);
  });

  it("is found whatever sits between the two", () => {
    expect(
      barsLeftBehind(
        'List { }\n.lonePage()\n.task(id: x) { read() }\n.bottomBar(note: n) { Text("a") }',
      ),
    ).toStrictEqual([2]);

    expect(barsLeftBehind('List { }.bottomBar { Text("a") }.lonePage()')).toStrictEqual([]);
  });
});
