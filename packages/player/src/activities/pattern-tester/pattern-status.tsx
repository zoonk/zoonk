"use client";

import { type FormulaReading } from "@zoonk/core/library/activities/templates/_utils/pattern-checks";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";

const SHOWN_START = 12;

export type PatternStatusState =
  | Exclude<FormulaReading, { kind: "readable" }>
  | { kind: "empty" }
  | { kind: "none" }
  | { kind: "passing"; passing: number; total: number }
  | { kind: "unfinishedPattern" }
  | { kind: "unsafePattern" };

const MISTAKES: ReadonlySet<PatternStatusState["kind"]> = new Set([
  "unknownName",
  "unreadable",
  "unsafePattern",
]);

/** The end of what the learner typed, so a long formula still fits on the line. */
function tail(text: string): string {
  return text.length > SHOWN_START ? `…${text.slice(-SHOWN_START)}` : text;
}

function useStatusText(names: readonly string[]) {
  const t = useExtracted();
  const locale = useAppLocale();
  const listed = new Intl.ListFormat(locale, { style: "long", type: "conjunction" }).format(names);

  return function textFor(state: PatternStatusState): string | null {
    switch (state.kind) {
      case "empty":
        return t("Results show as you type.");
      case "passing":
        return t(
          "{passing, plural, =0 {# of {total} examples pass.} one {# of {total} examples pass.} other {# of {total} examples pass.}}",
          { passing: state.passing, total: String(state.total) },
        );
      case "openBracket":
        return t("Close the bracket to see your results.");
      case "unfinished":
        return t("Finish the formula to see your results.");
      case "unfinishedPattern":
        return t("Finish the pattern to see your results.");
      case "unsafePattern":
        return t("Don't repeat a group that already repeats.");
      case "unknownName":
        return t({
          description:
            "Under a formula field. {name} is a letter or cell the learner typed that the task doesn't have, like x; {names} lists the ones it has, like p, or A1 and B1.",
          message: "There's no {name} in this task. Use {names}.",
          values: { name: state.name, names: listed },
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
      case "none":
        return null;
      default:
        return null;
    }
  };
}

/** Every line the status can show in this mode, so the room it keeps fits the longest. */
function candidateStates({
  mode,
  names,
  total,
}: {
  mode: "formula" | "regex";
  names: readonly string[];
  total: number;
}): PatternStatusState[] {
  if (mode === "regex") {
    return [{ kind: "unfinishedPattern" }, { kind: "unsafePattern" }];
  }

  return [
    { kind: "empty" },
    { kind: "openBracket" },
    { kind: "unfinished" },
    { kind: "passing", passing: total, total },
    { kind: "unknownName", name: names.at(-1) ?? "x" },
    { kind: "unreadable", readUpTo: "x".repeat(SHOWN_START + 1) },
  ];
}

/**
 * One line above the examples. It keeps the room of its longest line at any text size, so a
 * message never moves the examples.
 */
export function PatternStatus({
  mode,
  names,
  state,
  total,
}: {
  mode: "formula" | "regex";
  names: readonly string[];
  state: PatternStatusState;
  total: number;
}) {
  const textFor = useStatusText(names);
  const allPass = state.kind === "passing" && state.passing === state.total;
  const reserved = candidateStates({ mode, names, total }).map((candidate) => textFor(candidate));

  return (
    <div className="grid text-sm">
      {reserved.map((text) => (
        <span
          aria-hidden="true"
          className="invisible col-start-1 row-start-1 before:content-[attr(data-room)]"
          data-room={text ?? ""}
          key={text}
        />
      ))}

      <p
        aria-live="polite"
        className={cn(
          "col-start-1 row-start-1",
          MISTAKES.has(state.kind) && "text-destructive-text",
          allPass && "text-success-text",
          !MISTAKES.has(state.kind) && !allPass && "text-muted-foreground",
        )}
        role="status"
      >
        {textFor(state)}
      </p>
    </div>
  );
}
