"use client";

import { cn } from "@zoonk/ui/lib/utils";
import { Check, X } from "lucide-react";
import { useExtracted } from "next-intl";
import { ACTIVITY_CARD_CLASS, ACTIVITY_LINE_CLASS } from "../_components/activity-canvas";
import { keyedByPosition } from "../_utils/position-keys";
import { type SampleResult } from "./pattern-results";

function MarkedSample({ result, shouldMatch }: { result: SampleResult; shouldMatch: boolean }) {
  const { match, sample } = result;

  if (!match || match.end === match.start) {
    return sample;
  }

  return (
    <>
      {sample.slice(0, match.start)}
      <mark
        className={cn(
          "rounded",
          shouldMatch
            ? "bg-success/15 text-success-text"
            : "bg-destructive/15 text-destructive-text",
        )}
      >
        {sample.slice(match.start, match.end)}
      </mark>
      {sample.slice(match.end)}
    </>
  );
}

function Sample({
  result,
  sample,
  shouldMatch,
}: {
  result: SampleResult | null;
  sample: string;
  shouldMatch: boolean;
}) {
  const t = useExtracted();
  const Icon = result?.passes ? Check : X;

  return (
    <li
      className={cn(
        ACTIVITY_CARD_CLASS,
        "font-code flex min-h-9 items-center gap-2 py-1.5 text-sm",
        result && (result.passes ? ACTIVITY_LINE_CLASS.right : ACTIVITY_LINE_CLASS.wrong),
      )}
    >
      <span className="min-w-0 wrap-anywhere whitespace-pre-wrap">
        {result ? <MarkedSample result={result} shouldMatch={shouldMatch} /> : sample}
      </span>

      {/* The mark's room is there from the start, so a test moves nothing. */}
      <span className={cn("ms-auto shrink-0", !result && "invisible")}>
        <Icon
          aria-hidden="true"
          className={cn("size-4", result?.passes ? "text-success-text" : "text-destructive-text")}
        />
        {result && (
          <span className="sr-only">{result.match ? t("matches") : t("doesn’t match")}</span>
        )}
      </span>
    </li>
  );
}

/** Texts that go in, or stay out, each showing what the pattern did with it once it's tested. */
export function RegexSampleList({
  label,
  results,
  samples,
  shouldMatch,
}: {
  label: string;
  results: readonly SampleResult[] | null;
  samples: readonly string[];
  shouldMatch: boolean;
}) {
  return (
    <section aria-label={label} className="flex min-w-0 flex-col gap-1.5">
      <p className="text-muted-foreground text-sm">{label}</p>
      <ul className="flex flex-col gap-1.5">
        {keyedByPosition(samples, (sample) => sample).map(({ item, key }, index) => (
          <Sample
            key={key}
            result={results?.[index] ?? null}
            sample={item}
            shouldMatch={shouldMatch}
          />
        ))}
      </ul>
    </section>
  );
}
