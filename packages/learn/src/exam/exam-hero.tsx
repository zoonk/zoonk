"use client";

import { type ExamDay } from "@zoonk/core/exams/view/exam-view-contract";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { DateLeaf } from "@zoonk/ui/components/date-leaf";
import { DetailFacts, DetailHero, DetailHeroText, DetailTitle } from "@zoonk/ui/components/detail";
import { useExtracted } from "next-intl";
import { DaysLeft, useDaysLeftText } from "../_components/days-left";
import { DetailsDrawer } from "../_components/details-drawer";
import { FactSegments } from "../_components/task-meta";
import { useFormatIsoDate, useIsoToday } from "../_utils/iso-date";
import { toLabelCase } from "../_utils/label-case";
import { useAppLocale } from "../_utils/locale";
import { useFormatTimeOfDay } from "../_utils/time-format";
import { useExamScreen } from "./exam-context";

/** An exam whose notice names only the month: its days aren't known, so they're written. */
function MonthFacts() {
  const { exam } = useExamScreen();
  const formatDate = useFormatIsoDate();

  const months = exam.days.map((day) => ({
    content: (
      <span className="whitespace-nowrap">
        {toLabelCase(formatDate(day.date, "sentenceMonth", { year: "always" }))}
      </span>
    ),
    key: day.date,
  }));

  return months.length > 0 ? (
    <DetailFacts>
      <FactSegments facts={months} />
    </DetailFacts>
  ) : null;
}

function useDateTag(): { label: string; text: string } | null {
  const t = useExtracted();
  const { exam } = useExamScreen();

  if (exam.days.length === 0 || exam.noticeDay || exam.noSitting) {
    return null;
  }

  if (exam.namedMonth) {
    return { label: t("Day not set yet"), text: t("We'll tell you the day once it's set.") };
  }

  return exam.daysEstimated
    ? {
        label: t("Estimated dates"),
        text: t({
          description: "Opened from the Estimated dates tag",
          message: "The official dates aren't out yet. We'll tell you when they are.",
        }),
      }
    : null;
}

function DateTag() {
  const tag = useDateTag();

  if (!tag) {
    return null;
  }

  return (
    <DetailsDrawer label={tag.label} title={tag.label} trigger="tag">
      <p className="text-muted-foreground">{tag.text}</p>
    </DetailsDrawer>
  );
}

function useDayName() {
  const t = useExtracted();
  const { exam } = useExamScreen();

  return function dayName(index: number): string | null {
    return exam.days.length > 1 ? t("Day {number, number}", { number: index + 1 }) : null;
  };
}

function DayLeaves() {
  const locale = useAppLocale();
  const today = useIsoToday();
  const dayName = useDayName();
  const { exam } = useExamScreen();

  return (
    <ol className="flex shrink-0 gap-2" data-slot="exam-days">
      {exam.days.map((day, index) => (
        <li className="flex flex-col items-center gap-2" key={day.date}>
          <DateLeaf isoDate={day.date} locale={locale} today={today} />
          {dayName(index) && (
            <span className="text-muted-foreground text-xs leading-none">{dayName(index)}</span>
          )}
        </li>
      ))}
    </ol>
  );
}

function Countdown() {
  const daysLeftText = useDaysLeftText();
  const { exam } = useExamScreen();
  const days = exam.daysLeft;

  if (days === null || days <= 0) {
    return null;
  }

  return (
    <p className="min-w-0" data-slot="exam-countdown">
      <span aria-hidden="true">
        <BigQuantity className="text-6xl">
          {daysLeftText(days, { estimated: exam.daysEstimated })}
        </BigQuantity>
      </span>
      <span className="sr-only">
        <DaysLeft days={days} estimated={exam.daysEstimated} />
      </span>
    </p>
  );
}

function useComingDay(): { day: ExamDay; index: number } | null {
  const { exam } = useExamScreen();
  const today = useIsoToday();
  const index = exam.days.findIndex((day) => day.date >= today);
  const day = exam.days[index];

  return day ? { day, index } : null;
}

function ComingDay() {
  const t = useExtracted();
  const locale = useAppLocale();
  const today = useIsoToday();
  const dayName = useDayName();
  const formatTimeOfDay = useFormatTimeOfDay();
  const { exam } = useExamScreen();
  const coming = useComingDay();

  if (!coming) {
    return null;
  }

  const when = exam.stage === "dayBefore" ? t("Tomorrow") : t("Today");
  const time = coming.day.startTime ? formatTimeOfDay(coming.day.startTime) : null;
  const facts = [time, dayName(coming.index)].filter((fact) => fact !== null);

  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-3" data-slot="exam-coming-day">
      <DateLeaf isoDate={coming.day.date} locale={locale} size="page" soon today={today} />
      <div className="flex max-w-full flex-col gap-2 wrap-break-word">
        <p className="text-readout text-4xl">{when}</p>
        {facts.length > 0 && (
          <p className="text-muted-foreground font-mono text-sm tabular-nums">
            {facts.join(" · ")}
          </p>
        )}
      </div>
    </div>
  );
}

function Days() {
  const { exam } = useExamScreen();

  if (exam.namedMonth) {
    return (
      <>
        <MonthFacts />
        <Countdown />
        <DateTag />
      </>
    );
  }

  if ((exam.stage === "dayBefore" || exam.stage === "examDay") && !exam.daysEstimated) {
    return <ComingDay />;
  }

  if (exam.days.length === 0) {
    return null;
  }

  return (
    <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-6">
      <Countdown />
      <div className="flex flex-col items-start gap-3">
        <DayLeaves />
        <DateTag />
      </div>
    </div>
  );
}

export function ExamHero({ titleEnd }: { titleEnd: React.ReactNode }) {
  const { exam } = useExamScreen();

  return (
    <DetailHero>
      <DetailHeroText className="gap-6">
        <div className="flex items-center justify-between gap-3">
          <DetailTitle>{exam.examName}</DetailTitle>
          {titleEnd}
        </div>
        <Days />
      </DetailHeroText>
    </DetailHero>
  );
}
