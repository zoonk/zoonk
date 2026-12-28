import { normalizeProgramOutput } from "@zoonk/utils/program-output";
import { type ProgramRun } from "../_sandbox/run-program";

type Mistake = { feedback: string; output: string };

export function sameOutput(first: string, second: string): boolean {
  return normalizeProgramOutput(first) === normalizeProgramOutput(second);
}

const SHOWN_CHARACTERS = 60;
const PLAIN_NUMBER = /^-?\d+(?:\.\d+)?$/u;

export type RunHint =
  | { feedback: string; kind: "authored" }
  | { kind: "inputNotRead" }
  | { count: number; kind: "inputPartlyRead"; read: number }
  | { kind: "extraBlank" | "missingBlank"; line: number }
  | { expected: string; kind: "blank" | "missing"; line: number }
  | { actual: string; kind: "extra" | "shouldBeBlank"; line: number }
  | {
      actual: string;
      expected: string;
      kind: "decimal" | "differs" | "letterCase" | "numberFormat" | "spacing";
      line: number;
    };

/** A value goes inside backticks in the hint, so a backtick in it would end the code early. */
function shown(value: string): string {
  const characters = value.replaceAll("`", "'").match(/./gsu) ?? [];
  const kept = characters.slice(0, SHOWN_CHARACTERS).join("");
  return characters.length > SHOWN_CHARACTERS ? `${kept}…` : kept;
}

/** A plain number written without leading or trailing zeros, so `5.0`, `05` and `5` read alike. */
function canonicalNumber(text: string): string {
  const [whole = "", fraction = ""] = text.replace(/^-/u, "").split(".");
  const digits = whole.replace(/^0+(?=\d)/u, "");
  const decimals = fraction.replace(/0+$/u, "");
  const value = decimals ? `${digits}.${decimals}` : digits;
  return text.startsWith("-") && value !== "0" ? `-${value}` : value;
}

function outputLinesOf(output: string): string[] {
  const normalized = normalizeProgramOutput(output);
  return normalized ? normalized.split("\n") : [];
}

/** The 1-based output lines a run printed as expected, which tell a run that got closer. */
export function matchingLines({ expected, output }: { expected: string; output: string }) {
  const printed = outputLinesOf(output);

  return outputLinesOf(expected).flatMap((line, index) =>
    printed[index] === line ? [index + 1] : [],
  );
}

function differingLine({
  actual,
  expected,
  line,
}: {
  actual: string;
  expected: string;
  line: number;
}): RunHint {
  if (actual === "") {
    return { expected: shown(expected), kind: "blank", line };
  }

  if (expected === "") {
    return { actual: shown(actual), kind: "shouldBeBlank", line };
  }

  const values = { actual: shown(actual), expected: shown(expected), line };

  if (
    PLAIN_NUMBER.test(actual) &&
    PLAIN_NUMBER.test(expected) &&
    canonicalNumber(actual) === canonicalNumber(expected)
  ) {
    return {
      ...values,
      kind: actual.includes(".") && !expected.includes(".") ? "decimal" : "numberFormat",
    };
  }

  if (actual.replaceAll(/\s/gu, "") === expected.replaceAll(/\s/gu, "")) {
    return { ...values, kind: "spacing" };
  }

  if (actual.toLowerCase() === expected.toLowerCase()) {
    return { ...values, kind: "letterCase" };
  }

  return { ...values, kind: "differs" };
}

function firstDifference({
  expected,
  output,
}: {
  expected: string;
  output: string;
}): RunHint | null {
  const wanted = outputLinesOf(expected);
  const printed = outputLinesOf(output);

  for (let index = 0; index < Math.max(wanted.length, printed.length); index += 1) {
    const actual = printed[index];
    const target = wanted[index];
    const line = index + 1;

    if (actual === undefined) {
      if (target === undefined) {
        return null;
      }

      return target === ""
        ? { kind: "missingBlank", line }
        : { expected: shown(target), kind: "missing", line };
    }

    if (target === undefined) {
      return actual === ""
        ? { kind: "extraBlank", line }
        : { actual: shown(actual), kind: "extra", line };
    }

    if (actual !== target) {
      return differingLine({ actual, expected: target, line });
    }
  }

  return null;
}

/**
 * What a finished run that missed the expected output got wrong, in the same order on every
 * platform: the exercise's own mistake, Input it didn't read (`readLines` is null when the runtime
 * can't count), then the first output line that differs.
 */
export function runHint({
  expected,
  input,
  mistakes,
  output,
  readLines,
}: {
  expected: string;
  input: readonly string[];
  mistakes: readonly Mistake[];
  output: string;
  readLines: number | null;
}): RunHint | null {
  if (sameOutput(output, expected)) {
    return null;
  }

  const mistake = mistakes.find((each) => sameOutput(each.output, output));

  if (mistake) {
    return { feedback: mistake.feedback, kind: "authored" };
  }

  if (input.length > 0 && readLines === 0) {
    return { kind: "inputNotRead" };
  }

  if (readLines !== null && readLines > 0 && readLines < input.length) {
    return { count: input.length, kind: "inputPartlyRead", read: readLines };
  }

  return firstDifference({ expected, output });
}

/** A line of the program's screen: what a run printed there, and what the exercise asks for. */
export type ScreenLine = { expected?: string; printed?: string };

function linesOf(output: string): string[] {
  const text = output.replace(/(?:\r\n|[\r\n])$/u, "");
  return text === "" ? [] : text.split(/\r\n|[\r\n]/u);
}

/** `expected` is null where the program has nothing to match, and `output` until it has run. */
export function screenLines({
  expected,
  output,
}: {
  expected: string | null;
  output: string | null;
}): ScreenLine[] {
  const wanted = expected === null ? [] : linesOf(normalizeProgramOutput(expected));

  const printed =
    output === null ? [] : linesOf(expected === null ? output : normalizeProgramOutput(output));

  return Array.from({ length: Math.max(wanted.length, printed.length) }, (_, index) => ({
    expected: wanted[index],
    printed: printed[index],
  }));
}

const LINE_MS = 160;
const PRINT_MS = 1000;

/** Printed lines land one after another, all within a second. */
export function printPace(count: number): number {
  return count === 0 ? 0 : Math.min(LINE_MS, PRINT_MS / count);
}

export function printTime(output: string): number {
  const { length } = linesOf(output);
  return length * printPace(length);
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
