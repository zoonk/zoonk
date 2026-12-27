import {
  type ProgramLanguage,
  isSandboxLanguage,
} from "@zoonk/core/library/activities/programs/program-languages";
import { PROGRAM_TIME_LIMIT_MS } from "@zoonk/core/library/activities/programs/program-limits";
import { MS_PER_SECOND } from "@zoonk/utils/date";
import { useExtracted } from "next-intl";
import { RunText } from "../_sandbox/run-failure";
import { type ProgramRun } from "../_sandbox/run-program";
import { type RunHint, hasPythonSyntaxHint, runHint } from "./code-runner-program";

/** A run hint in the learner's words, with each output value in backticks so it reads as code. */
function useRunHintText(hint: RunHint | null): string | null {
  const t = useExtracted();

  if (!hint) {
    return null;
  }

  switch (hint.kind) {
    case "authored":
      return hint.feedback;
    case "inputNotRead":
      return t(
        "Your program never read the Input. Read it in your code instead of typing the value yourself.",
      );
    case "inputPartlyRead":
      return t("Your program read {read} of the {count} Input lines.", {
        count: String(hint.count),
        read: String(hint.read),
      });
    case "missing":
      return t("Output line {line} is missing. `{expected}` is expected there.", {
        expected: hint.expected,
        line: String(hint.line),
      });
    case "extra":
      return t("Output line {line}, `{actual}`, is one line more than expected.", {
        actual: hint.actual,
        line: String(hint.line),
      });
    case "missingBlank":
      return t("Output line {line} is missing. A blank line is expected there.", {
        line: String(hint.line),
      });
    case "extraBlank":
      return t("Output line {line} is a blank line more than expected.", {
        line: String(hint.line),
      });
    case "blank":
      return t("Output line {line} is blank, but `{expected}` is expected.", {
        expected: hint.expected,
        line: String(hint.line),
      });
    case "shouldBeBlank":
      return t("Output line {line} should be blank, but it’s `{actual}`.", {
        actual: hint.actual,
        line: String(hint.line),
      });
    case "decimal":
      return t(
        "Output line {line} is `{actual}`, but `{expected}` is expected. Same number with a decimal point: print it as a whole number.",
        { actual: hint.actual, expected: hint.expected, line: String(hint.line) },
      );
    case "numberFormat":
      return t(
        "Output line {line} is `{actual}`, but `{expected}` is expected. Same number, written another way.",
        { actual: hint.actual, expected: hint.expected, line: String(hint.line) },
      );
    case "spacing":
      return t(
        "Output line {line} is `{actual}`, but `{expected}` is expected. Only the spaces differ.",
        { actual: hint.actual, expected: hint.expected, line: String(hint.line) },
      );
    case "letterCase":
      return t(
        "Output line {line} is `{actual}`, but `{expected}` is expected. Only capital letters differ.",
        { actual: hint.actual, expected: hint.expected, line: String(hint.line) },
      );
    case "differs":
      return t("Output line {line} is `{actual}`, but `{expected}` is expected.", {
        actual: hint.actual,
        expected: hint.expected,
        line: String(hint.line),
      });
    default:
      return hint satisfies never;
  }
}

/** Our servers stop a program's build and its run at different limits, so a time can't be named. */
function useTimeoutText(language: ProgramLanguage): string {
  const t = useExtracted();

  if (isSandboxLanguage(language)) {
    return t("Stopped because it took too long. Is there a loop that never ends?");
  }

  return t("Stopped after {seconds} seconds. Is there a loop that never ends?", {
    seconds: String(PROGRAM_TIME_LIMIT_MS[language] / MS_PER_SECOND),
  });
}

/** Why a run stopped before its end. Null for one that finished. */
function useStopText(language: ProgramLanguage, run: ProgramRun | null): React.ReactNode {
  const t = useExtracted();
  const timeoutText = useTimeoutText(language);

  if (run?.stop === "error" && run.error) {
    const { line, message: error } = run.error;
    const code = () => <RunText>{error}</RunText>;

    if (language === "python" && line !== null && hasPythonSyntaxHint(error)) {
      return t.rich(
        "Line {line}. Check the punctuation and matching quotes on this line. <error></error>",
        { error: code, line: String(line) },
      );
    }

    return line === null
      ? code()
      : t.rich("Line {line}: <error></error>", { error: code, line: String(line) });
  }

  if (run?.stop === "timeout") {
    return timeoutText;
  }

  return run?.stop === "tooMuchOutput"
    ? t("Stopped because it printed too much. Is there a loop that never ends?")
    : null;
}

/** What a run that didn't come out right says: why it stopped, or the first thing it got wrong. */
export function useRunWords({
  expected,
  input,
  language,
  mistakes,
  run,
}: {
  expected: string | null;
  input: readonly string[];
  language: ProgramLanguage;
  mistakes: Parameters<typeof runHint>[0]["mistakes"];
  run: ProgramRun | null;
}): { line: React.ReactNode; word: string | null } | null {
  const t = useExtracted();
  const stopped = useStopText(language, run);

  const missed = useRunHintText(
    run?.stop === "done" && expected !== null
      ? runHint({ expected, input, mistakes, output: run.output, readLines: run.readLines })
      : null,
  );

  const line = stopped ?? missed;

  if (!run || !line) {
    return null;
  }

  return {
    line,
    word: run.stop === "done" && run.output.trim() === "" ? t("Nothing printed") : null,
  };
}
