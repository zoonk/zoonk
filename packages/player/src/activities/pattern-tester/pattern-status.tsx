"use client";

import { type FormulaReading } from "@zoonk/core/library/activities/templates/_utils/pattern-checks";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";

const SHOWN_START = 12;

export type PatternStatusState =
  | Exclude<FormulaReading, { kind: "readable" }>
  | { kind: "empty" }
  | { kind: "invalidPattern" }
  | { kind: "passing"; passing: number; total: number }
  | { kind: "unavailable" };

const MISTAKES: ReadonlySet<PatternStatusState["kind"]> = new Set([
  "invalidPattern",
  "unknownName",
  "unreadable",
]);

/** The end of what the learner typed, so a long formula still fits on the line. */
function tail(text: string): string {
  return text.length > SHOWN_START ? `…${text.slice(-SHOWN_START)}` : text;
}

function useStatusText(state: PatternStatusState, names: readonly string[]): string | null {
  const t = useExtracted();
  const locale = useAppLocale();

  switch (state.kind) {
    case "empty":
      return t("Results show as you type.");
    case "passing":
      return t(
        "{passing, plural, =0 {# of {total} examples pass.} one {# of {total} examples pass.} other {# of {total} examples pass.}}",
        { passing: state.passing, total: String(state.total) },
      );
    case "invalidPattern":
      return t(
        "This pattern can't run. Check that brackets close, and don't repeat a group that already repeats inside.",
      );
    case "openBracket":
      return t("Close the bracket to see your results.");
    case "unfinished":
      return t("Finish the formula to see your results.");
    case "unknownName":
      return t({
        description:
          "Under a formula field. {name} is a letter or cell the learner typed that the task doesn't have, like x; {names} lists the ones it has, like p, or A1 and B1.",
        message: "There's no {name} in this task. Use {names}.",
        values: {
          name: state.name,
          names: new Intl.ListFormat(locale, { style: "long", type: "conjunction" }).format(names),
        },
      });
    case "unreadable":
      return state.readUpTo
        ? t({
            description:
              "Under a formula field. {start} is the start of the learner's formula, up to the part that can't be read.",
            message: "Can't read what comes after “{start}”.",
            values: { start: tail(state.readUpTo) },
          })
        : t("Can't read this formula.");
    case "unavailable":
      return null;
    default:
      return null;
  }
}

/** One line above the examples, always there so a message never moves them. */
export function PatternStatus({
  names,
  state,
}: {
  names: readonly string[];
  state: PatternStatusState;
}) {
  const text = useStatusText(state, names);
  const allPass = state.kind === "passing" && state.passing === state.total;

  return (
    <p
      aria-live="polite"
      className={cn(
        "min-h-5 text-sm",
        MISTAKES.has(state.kind) && "text-destructive-text",
        allPass && "text-success-text",
        !MISTAKES.has(state.kind) && !allPass && "text-muted-foreground",
      )}
      role="status"
    >
      {text}
    </p>
  );
}
