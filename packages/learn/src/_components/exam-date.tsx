"use client";

import { type PlanPathFields } from "@zoonk/core/plans/plan-path-view-contract";
import { cn } from "@zoonk/ui/lib/utils";
import { getIsoDateParts } from "@zoonk/utils/date-format";
import { FlagIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useFormatIsoDate } from "../_utils/iso-date";
import { useAppLocale } from "../_utils/locale";
import { MonthYear } from "./finish-readout";

type ExamDate = NonNullable<PlanPathFields["examDate"]>;

const ESTIMATE_MARK = "~";

/** The year and what joins it to the day: ", 2027", "2027年". */
const YEAR_PARTS = 2;

type DatePart = { small: boolean; text: string };

function join(parts: readonly Intl.DateTimeFormatPart[]): string {
  return parts.map(({ value }) => value).join("");
}

/**
 * The day and month big and the year small, in the language's order: a year written last drops the
 * words that join it ("Mar 14" "2027"), and one written first keeps its own ("2027年" "3月14日").
 */
function useDayYearParts(isoDate: string): DatePart[] {
  const locale = useAppLocale();
  const parts = getIsoDateParts({ isoDate, locale, today: isoDate, year: "always" });

  return parts[0]?.type === "year"
    ? [
        { small: true, text: join(parts.slice(0, YEAR_PARTS)) },
        { small: false, text: join(parts.slice(YEAR_PARTS)) },
      ]
    : [
        { small: false, text: join(parts.slice(0, -YEAR_PARTS)) },
        { small: true, text: join(parts.slice(-1)) },
      ];
}

function DayYear({ isoDate }: { isoDate: string }) {
  return useDayYearParts(isoDate).map((part) =>
    part.small ? (
      <span className="text-muted-foreground text-compact font-medium tracking-normal" key="year">
        {part.text}
      </span>
    ) : (
      <span key="day">{part.text}</span>
    ),
  );
}

function useExamDateText() {
  const t = useExtracted();
  const formatDate = useFormatIsoDate();

  return ({
    date,
    estimated,
    namedMonth,
  }: {
    date: string;
    estimated: boolean;
    namedMonth: boolean;
  }) => {
    const written = formatDate(date, namedMonth ? "sentenceMonth" : "sentence", { year: "always" });

    return estimated
      ? t({
          description:
            "Read aloud for an exam's date that isn't confirmed yet, such as “Exam day: about March 14, 2027”.",
          message: "Exam day: about {date}",
          values: { date: written },
        })
      : t({
          description: "Read aloud for an exam's confirmed date.",
          message: "Exam day: {date}",
          values: { date: written },
        });
  };
}

/**
 * The exam's day as the Plan's second readout: a flag, the day and month, the year small. A date that
 * isn't confirmed is the same readout in gray behind a "~". Nothing while the date isn't known.
 */
export function ExamDateReadout({
  className,
  examDate,
}: {
  className?: string;
  examDate: Pick<ExamDate, "date" | "estimated" | "namedMonth">;
}) {
  const examDateText = useExamDateText();
  const { date, estimated, namedMonth } = examDate;

  if (!date) {
    return null;
  }

  return (
    <span
      className={cn("flex max-w-full items-baseline gap-1.5", className)}
      data-estimated={estimated || undefined}
      data-slot="exam-date"
    >
      <FlagIcon
        aria-hidden="true"
        className="text-muted-foreground size-3.5 shrink-0 self-center"
      />
      <span className="sr-only">{examDateText({ date, estimated, namedMonth })}</span>
      <span
        aria-hidden="true"
        className={cn(
          "text-readout flex flex-wrap items-baseline gap-x-1.5 gap-y-1 text-2xl leading-none",
          estimated && "text-muted-foreground",
        )}
      >
        {estimated && <span className="-me-1.5">{ESTIMATE_MARK}</span>}
        {namedMonth ? <MonthYear isoDate={date} /> : <DayYear isoDate={date} />}
      </span>
    </span>
  );
}
