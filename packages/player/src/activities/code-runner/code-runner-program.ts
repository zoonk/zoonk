import { type OutputRange } from "@zoonk/learn/code/program-output";
import { normalizeProgramOutput } from "@zoonk/utils/program-output";
import { type ProgramRun } from "../_sandbox/run-program";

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

function differingRange(line: string, sharedStart: string, sharedEnd: string): OutputRange | null {
  if (line.length === sharedStart.length + sharedEnd.length) {
    return null;
  }

  return { from: sharedStart.length, to: line.length - sharedEnd.length };
}

function sharedCharacters(first: readonly string[], second: readonly string[]) {
  const differing = first.findIndex((character, index) => character !== second[index]);
  return differing === -1 ? first.length : differing;
}

function outputDifference({ expected, output }: { expected: string; output: string }) {
  const printed = output.match(/./gsu) ?? [];
  const wanted = expected.match(/./gsu) ?? [];
  const prefix = sharedCharacters(printed, wanted);

  const suffix = sharedCharacters(
    printed.slice(prefix).toReversed(),
    wanted.slice(prefix).toReversed(),
  );

  const start = printed.slice(0, prefix).join("");
  const end = suffix === 0 ? "" : printed.slice(-suffix).join("");

  return {
    expected: differingRange(expected, start, end),
    output: differingRange(output, start, end),
  };
}

function rowsOf(text: string) {
  const normalized = normalizeProgramOutput(text);
  return normalized ? normalized.split("\n") : [];
}

export function outputRows({ expected, output }: { expected: string; output: string | null }) {
  const target = rowsOf(expected);
  const printed = output === null ? [] : rowsOf(output);

  return Array.from({ length: Math.max(target.length, printed.length) }, (_, index) => {
    const wanted = target.at(index);
    const actual = printed.at(index);
    const matches = output !== null && wanted === actual;

    return {
      difference:
        output !== null && !matches
          ? outputDifference({ expected: wanted ?? "", output: actual ?? "" })
          : null,
      expected: wanted,
      matches,
      number: index + 1,
      output: actual,
    };
  });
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

export function codeWork({
  edits,
  input,
  run,
}: {
  edits: Record<number, string>;
  input: readonly string[];
  run: ProgramRun | null;
}) {
  return {
    edits: Object.entries(edits).map(([line, text]) => ({ line: Number(line), text })),
    input: [...input],
    kind: "code" as const,
    run:
      run && run.stop !== "unavailable"
        ? {
            error: run.error?.message ?? null,
            output: run.output,
            readLines: run.readLines,
            stop: run.stop,
          }
        : null,
  };
}
