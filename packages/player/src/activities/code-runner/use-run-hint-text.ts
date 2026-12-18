import { useExtracted } from "next-intl";
import { type RunHint } from "./code-runner-program";

/** A run hint in the learner's words, with each output value in backticks so it reads as code. */
export function useRunHintText(hint: RunHint | null): string | null {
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
