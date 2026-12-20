import { globSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const SOURCES = path.join(import.meta.dirname, "../Zoonk");

/** The ways into a goal, whose bars draw their other action one way (zoonk-design's other-action.md). */
const FOLDERS = ["Onboarding", "PlanLink", "PlacementTest", "FocusTest"];

const LOUD = /\.buttonStyle\(\s*\.(?:outline|secondary)\s*\)/u;

type Source = { file: string; text: string };

/** Comments and string literals blanked, so a brace or a style inside them counts for nothing. */
function code(text: string) {
  return text
    .replaceAll(/\/\/.*$/gmu, (comment) => " ".repeat(comment.length))
    .replaceAll(/"(?:\\.|[^"\\\n])*"/gu, (literal) => `"${" ".repeat(literal.length - 2)}"`);
}

/** The text between the first `{` at or after `from` and the brace that closes it. */
function block(text: string, from: number) {
  const open = text.indexOf("{", from);

  if (open === -1) {
    return "";
  }

  let depth = 0;

  for (let index = open; index < text.length; index += 1) {
    if (text[index] === "{") {
      depth += 1;
    } else if (text[index] === "}") {
      depth -= 1;

      if (depth === 0) {
        return text.slice(open, index + 1);
      }
    }
  }

  return text.slice(open);
}

/** Past a call's parenthesized arguments, where its trailing closure starts. */
function afterArguments(text: string, from: number) {
  const open = /^\s*\(/u.exec(text.slice(from));

  if (!open) {
    return from;
  }

  let depth = 0;

  for (let index = from + open[0].length - 1; index < text.length; index += 1) {
    if (text[index] === "(") {
      depth += 1;
    } else if (text[index] === ")") {
      depth -= 1;

      if (depth === 0) {
        return index + 1;
      }
    }
  }

  return text.length;
}

/** Names too common to follow: every view has a `body`. */
const SKIP = new Set(["body", "some", "View", "Text", "Button", "if", "let", "var", "self"]);

/**
 * The bodies of the views, functions and view properties a bar's closure reaches, two levels down:
 * a bar's buttons are often drawn by a helper, such as a result's `undo.button`.
 */
function reached(body: string, file: string, sources: Source[], depth = 2): Source[] {
  if (depth === 0) {
    return [];
  }

  // A type or a member (`undo?.button`) may live in any file; a bare name is this file's own.
  const anywhere = new Set(
    [...body.matchAll(/(?:\b(?<type>[A-Z]\w*)|\.(?<member>[a-z]\w*))\b/gu)].map(
      (match) => match.groups?.type ?? match.groups?.member ?? "",
    ),
  );

  const here = new Set(
    [...body.matchAll(/(?<![.\w])(?<name>[a-z_]\w*)\b/gu)].map((match) => match.groups?.name ?? ""),
  );

  return sources.flatMap((source) =>
    [...(source.file === file ? new Set([...anywhere, ...here]) : anywhere)]
      .filter((name) => !SKIP.has(name))
      .flatMap((name) => {
        const definition = new RegExp(
          `\\b(?:struct\\s+${name}\\b|func\\s+${name}\\s*\\(|var\\s+${name}\\s*:\\s*some\\s+View)`,
          "u",
        ).exec(source.text);

        if (!definition) {
          return [];
        }

        const part = { file: source.file, text: block(source.text, definition.index) };
        return [part, ...reached(part.text, source.file, sources, depth - 1)];
      }),
  );
}

describe("a bar's other action on the way into a goal", () => {
  it("is quiet words, never an outlined button beside the main action", () => {
    const sources = FOLDERS.flatMap((folder) =>
      globSync(`Features/${folder}/**/*.swift`, { cwd: SOURCES }).map((file) => ({
        file,
        text: code(readFileSync(path.join(SOURCES, file), "utf8")),
      })),
    );

    const loud = sources
      .flatMap(({ file, text }) =>
        [...text.matchAll(/\.bottomBar\b/gu)].flatMap((match) => {
          const body = block(text, afterArguments(text, match.index + match[0].length));
          const line = text.slice(0, match.index).split("\n").length;

          return [{ file, text: body }, ...reached(body, file, sources)]
            .filter((part) => LOUD.test(part.text))
            .map((part) => `${file}:${line}: the bar draws an outlined button (in ${part.file})`);
        }),
      )
      .toSorted();

    expect(
      [...new Set(loud)],
      "On the way into a goal a bar's other action is `.quietAction()`, which takes its own line over the main one on a phone, never outlined beside it",
    ).toStrictEqual([]);
  });
});
