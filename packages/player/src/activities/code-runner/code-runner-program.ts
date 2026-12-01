import { normalizeProgramOutput } from "@zoonk/core/library/activities/templates/_utils/text-normalizers";
import { type OutputRange } from "@zoonk/learn/code/program-output";

type Mistake = { feedback: string; output: string };

export function sameOutput(first: string, second: string): boolean {
  return normalizeProgramOutput(first) === normalizeProgramOutput(second);
}

export function mistakeFor(output: string, mistakes: readonly Mistake[]): Mistake | null {
  return mistakes.find((mistake) => sameOutput(mistake.output, output)) ?? null;
}

export function displayedOutput(output: string): string {
  return output.replace(/(?:\r\n|[\r\n])$/u, "");
}

type OutputLine = { offset: number; text: string };

function outputLines(output: string): OutputLine[] {
  const start = output.length - output.trimStart().length;

  return Array.from(
    output.trim().matchAll(/(?<break>^|\r\n|[\r\n])(?<line>[^\r\n]*)/gu),
    (match) => ({
      offset: start + match.index + (match.groups?.break?.length ?? 0),
      text: (match.groups?.line ?? "").replace(/[\t ]+$/u, ""),
    }),
  );
}

function differingRange(line: OutputLine | undefined, sharedStart: string, sharedEnd: string) {
  if (!line || line.text.length === sharedStart.length + sharedEnd.length) {
    return null;
  }

  return {
    from: line.offset + sharedStart.length,
    to: line.offset + line.text.length - sharedEnd.length,
  };
}

function sharedCharacters(first: readonly string[], second: readonly string[]) {
  const differing = first.findIndex((character, index) => character !== second[index]);
  return differing === -1 ? first.length : differing;
}

export function outputDifference({
  expected,
  output,
}: {
  expected: string;
  output: string;
}): { expected: OutputRange | null; output: OutputRange | null } | null {
  if (!output.trim()) {
    return null;
  }

  const actual = outputLines(output);
  const target = outputLines(expected);
  const longer = actual.length > target.length ? actual : target;

  const index = longer.findIndex(
    (_, position) => actual[position]?.text !== target[position]?.text,
  );

  if (index === -1) {
    return null;
  }

  const printed = actual[index]?.text.match(/./gsu) ?? [];
  const wanted = target[index]?.text.match(/./gsu) ?? [];
  const prefix = sharedCharacters(printed, wanted);

  const suffix = sharedCharacters(
    printed.slice(prefix).toReversed(),
    wanted.slice(prefix).toReversed(),
  );

  const start = printed.slice(0, prefix).join("");
  const end = suffix === 0 ? "" : printed.slice(-suffix).join("");

  return {
    expected: differingRange(target[index], start, end),
    output: differingRange(actual[index], start, end),
  };
}

const SYNTAX_HINT_PREFIXES = [
  "SyntaxError: invalid syntax. Perhaps you forgot a comma?",
  "SyntaxError: unterminated string literal",
  "SyntaxError: '(' was never closed",
  "SyntaxError: expected ':'",
];

export function hasPythonSyntaxHint(error: string): boolean {
  return SYNTAX_HINT_PREFIXES.some((prefix) => error.startsWith(prefix));
}

export function programWithEdits(
  starterCode: string,
  edits: Readonly<Record<number, string>>,
): string {
  return starterCode
    .split("\n")
    .map((line, index) => edits[index + 1] ?? line)
    .join("\n");
}
