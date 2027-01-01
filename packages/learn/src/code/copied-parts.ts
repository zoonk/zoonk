import { type LineRange } from "@zoonk/utils/code-fence";
import { type CodeToken, highlightCode } from "./highlight-code";

const OPENED_BY: Readonly<Record<string, string>> = { ")": "(", "]": "[", "}": "{" };
const OPENS = new Set(Object.values(OPENED_BY));
const BRACKET = /[()[\]{}]/gu;

/** Half of what a bracket opens breaks the file it's pasted in. */
function closesItself(tokens: readonly CodeToken[]): boolean {
  const open: string[] = [];

  const marks = tokens
    .filter(({ kind }) => kind !== "comment" && kind !== "string")
    .flatMap(({ text }) => text.match(BRACKET) ?? []);

  for (const mark of marks) {
    if (OPENS.has(mark)) {
      open.push(mark);
    } else if (open.pop() !== OPENED_BY[mark]) {
      return false;
    }
  }

  return open.length === 0;
}

/**
 * The marked lines that are worth a button of their own. With everything marked, the file's own
 * button copies the same.
 */
export function listCopiedParts({
  code,
  language,
  marked,
}: {
  code: string;
  language: string | null;
  marked: readonly LineRange[];
}): { code: string; from: number }[] {
  const lines = code.split("\n");
  const tokens = highlightCode(code, language);

  return marked
    .filter(
      ({ from, to }) =>
        to - from + 1 < lines.length && closesItself(tokens.slice(from - 1, to).flat()),
    )
    .map(({ from, to }) => ({ code: lines.slice(from - 1, to).join("\n"), from }));
}
