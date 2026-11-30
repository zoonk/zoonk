"use client";

import { cn } from "@zoonk/ui/lib/utils";
import { Check, X } from "lucide-react";
import { useExtracted } from "next-intl";
import { ACTIVITY_CARD_CLASS, ACTIVITY_LINE_CLASS } from "../_components/activity-canvas";
import { keyedByPosition } from "../_utils/position-keys";
import { type SampleResult, countPassing } from "./pattern-results";

function MarkedSample({ result, shouldMatch }: { result: SampleResult; shouldMatch: boolean }) {
  const { match, sample } = result;

  if (!match || match.end === match.start) {
    return <span className="whitespace-pre">{sample}</span>;
  }

  return (
    <span className="whitespace-pre">
      {sample.slice(0, match.start)}
      <mark
        className={cn(
          "rounded",
          shouldMatch
            ? "bg-success/10 text-success-text"
            : "bg-destructive/10 text-destructive-text",
        )}
      >
        {sample.slice(match.start, match.end)}
      </mark>
      {sample.slice(match.end)}
    </span>
  );
}

function SampleRow({ result, shouldMatch }: { result: SampleResult; shouldMatch: boolean }) {
  const t = useExtracted();

  const status = (() => {
    if (result.passes) {
      return shouldMatch ? t("matches") : t("doesn't match");
    }

    return shouldMatch ? t("no match") : t("matched");
  })();

  return (
    <li
      className={cn(
        ACTIVITY_CARD_CLASS,
        "flex min-h-11 items-center gap-2 py-2 font-mono text-sm",
        result.passes && cn(ACTIVITY_LINE_CLASS.right, "bg-success/10"),
        !result.passes && cn(ACTIVITY_LINE_CLASS.wrong, "bg-destructive/10"),
      )}
    >
      <MarkedSample result={result} shouldMatch={shouldMatch} />
      <span className="sr-only">{`, ${status}`}</span>

      <span aria-hidden="true" className="ml-auto flex shrink-0 items-center gap-1.5">
        {!result.passes && (
          <span className="text-destructive-text font-sans text-xs font-medium">{status}</span>
        )}
        {result.passes ? (
          <Check className="text-success-text size-4" />
        ) : (
          <X className="text-destructive-text size-4" />
        )}
      </span>
    </li>
  );
}

export type RegexProblem = "unfinished" | "unsafe";

/**
 * The list's count, or why the pattern can't be tested. It always keeps the count's room, so the
 * title never rewraps when results arrive.
 */
function RegexListNote({
  passing,
  problem,
  total,
}: {
  passing: number | null;
  problem?: RegexProblem;
  total: number;
}) {
  const t = useExtracted();

  if (problem) {
    return (
      <p
        aria-live="polite"
        className={cn(
          "text-xs",
          problem === "unsafe" ? "text-destructive-text font-medium" : "text-muted-foreground",
        )}
      >
        {problem === "unsafe" ? t("Don't repeat a repeating group") : t("Finish the pattern")}
      </p>
    );
  }

  return (
    <p
      aria-hidden={passing === null}
      className={cn(
        "text-xs tabular-nums",
        passing === null && "invisible",
        passing === total ? "text-muted-foreground" : "text-destructive-text font-medium",
      )}
    >
      {t(
        "{passing, plural, =0 {# of {total} pass} one {# of {total} pass} other {# of {total} pass}}",
        { passing: passing ?? total, total: String(total) },
      )}
    </p>
  );
}

export function RegexSampleList({
  label,
  problem,
  results,
  samples,
  shouldMatch,
}: {
  label: string;
  problem?: RegexProblem;
  results: readonly SampleResult[] | null;
  samples: readonly string[];
  shouldMatch: boolean;
}) {
  const passing = results ? countPassing(results) : null;

  return (
    <section aria-label={label} className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-sm font-medium">{label}</p>
        <RegexListNote passing={passing} problem={problem} total={samples.length} />
      </div>

      <ul className="flex flex-col gap-2">
        {results
          ? keyedByPosition(results, (result) => result.sample).map(({ item, key }) => (
              <SampleRow key={key} result={item} shouldMatch={shouldMatch} />
            ))
          : keyedByPosition(samples, (sample) => sample).map(({ item, key }) => (
              <li
                className={cn(
                  ACTIVITY_CARD_CLASS,
                  "flex min-h-11 items-center py-2 font-mono text-sm whitespace-pre",
                )}
                key={key}
              >
                {item}
              </li>
            ))}
      </ul>
    </section>
  );
}
