"use client";

import { type MockResult } from "@zoonk/core/exams/mocks/mock-contract";
import { MeterPart, MeterParts } from "@zoonk/ui/components/meter";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted, useFormatter } from "next-intl";

type AnswerCounts = { blank: number; partial: number; right: number; wrong: number };

function getAnswerCounts(result: MockResult): AnswerCounts | null {
  if (result.net) {
    return result.net;
  }

  if (!result.irt) {
    return null;
  }

  return {
    blank: result.blank,
    partial: 0,
    right: result.correct,
    wrong: result.total - result.correct - result.blank,
  };
}

export function hasAnswerCounts(result: MockResult): boolean {
  return getAnswerCounts(result) !== null || (!result.net && result.blank > 0);
}

function useAnswerParts(counts: AnswerCounts) {
  const t = useExtracted();

  const partial = {
    count: counts.partial,
    dot: "bg-muted-foreground/70",
    label: t({
      description: 'After a count of a mock exam\'s answers, like "2 partly right".',
      message: "partly right",
    }),
    part: "bg-muted-foreground/70",
  };

  const blank = {
    count: counts.blank,
    dot: "ring-muted-foreground/70 ring-1 ring-inset",
    label: t({
      description: 'After a count of a mock exam\'s answers, like "3 blank".',
      message: "blank",
    }),
    part: "",
  };

  return [
    {
      count: counts.right,
      dot: "bg-success",
      label: t({
        description: 'After a count of a mock exam\'s answers, like "22 right".',
        message: "right",
      }),
      part: "bg-success",
    },
    {
      count: counts.wrong,
      dot: "bg-destructive",
      label: t({
        description: 'After a count of a mock exam\'s answers, like "9 wrong".',
        message: "wrong",
      }),
      part: "bg-destructive",
    },
    ...(counts.partial > 0 ? [partial] : []),
    ...(counts.blank > 0 ? [blank] : []),
  ];
}

function AnswerMeter({ counts }: { counts: AnswerCounts }) {
  const format = useFormatter();
  const parts = useAnswerParts(counts);

  return (
    <div className="flex w-full flex-col gap-2" data-slot="mock-answers">
      <MeterParts>
        {parts
          .filter((part) => part.count > 0)
          .map((part) => (
            <MeterPart className={part.part} key={part.label} weight={part.count} />
          ))}
      </MeterParts>

      <ul className="text-muted-foreground flex flex-wrap items-center gap-x-5 gap-y-1 text-sm">
        {parts.map((part) => (
          <li className="flex items-center gap-1.5" key={part.label}>
            <span aria-hidden="true" className={cn("size-2 rounded-full", part.dot)} />
            <span className="text-foreground font-mono tabular-nums">
              {format.number(part.count)}
            </span>
            {part.label}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function MockResultAnswers({ result }: { result: MockResult }) {
  const t = useExtracted();
  const counts = getAnswerCounts(result);

  if (!hasAnswerCounts(result)) {
    return null;
  }

  return (
    <div className="flex w-full flex-col gap-3">
      {counts && <AnswerMeter counts={counts} />}
      {!result.net && result.blank > 0 && (
        <p className="text-muted-foreground text-xs">{t("Blank answers count as wrong.")}</p>
      )}
    </div>
  );
}
