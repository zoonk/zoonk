"use client";

import { type ExamFormatDay } from "@zoonk/core/exams/view/exam-view-contract";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted, useFormatter } from "next-intl";
import { ListGroup } from "../_components/list-group";
import { FactSegments } from "../_components/task-meta";
import { TITLE_ROW_CLASS } from "../_components/title-row";
import { useFormatDuration, useFormatTimeOfDay } from "../_utils/time-format";
import { useExamScreen } from "./exam-context";
import { useExamDayDate } from "./exam-labels";
import { useExamQuestionCount } from "./use-exam-question-count";

function useFormatTitle(days: number): string {
  const t = useExtracted();

  if (days === 1) {
    return t("The exam day");
  }

  return days === 2 ? t("The two days") : t("The {count, number} days", { count: days });
}

function useDayParts() {
  const format = useFormatter();
  const questionCount = useExamQuestionCount();

  return (day: ExamFormatDay): { count: string | null; parts: string } => {
    const questions = day.parts.reduce(
      (sum, part) => sum + (part.written ? 0 : (part.questions ?? 0)),
      0,
    );

    const parts = format.list(
      day.parts.map((part) => part.name),
      { type: "conjunction" },
    );

    const count = questions > 0 ? questionCount(questions) : null;

    return { count, parts };
  };
}

function useDayTitle() {
  const t = useExtracted();
  const dayDate = useExamDayDate();
  const formatTimeOfDay = useFormatTimeOfDay();
  const { exam } = useExamScreen();

  return function dayTitle({
    day,
    numbered,
  }: {
    day: ExamFormatDay;
    numbered: boolean;
  }): React.ReactNode {
    const number = t("Day {number, number}", { number: day.day });

    const startTime = exam.days.find((examDay) => examDay.date === day.date)?.startTime;
    const dated = day.date && dayDate(day.date, { estimated: exam.daysEstimated });

    const date = dated ? (
      <span className="whitespace-nowrap">
        {startTime
          ? t("{date} at {time}", { date: dated, time: formatTimeOfDay(startTime) })
          : dated}
      </span>
    ) : (
      t("Date to be confirmed")
    );

    return numbered ? (
      <FactSegments facts={[{ content: date, key: day.day.toString() }]} lead={number} />
    ) : (
      date
    );
  };
}

function DayRow({ day, numbered }: { day: ExamFormatDay; numbered: boolean }) {
  const dayTitle = useDayTitle();
  const dayParts = useDayParts();
  const formatDuration = useFormatDuration();
  const { count, parts } = dayParts(day);

  return (
    <li className="py-2.5">
      <span className={cn(TITLE_ROW_CLASS, "items-baseline")}>
        <span className="text-compact min-w-0 font-medium" data-slot="list-row-title">
          {dayTitle({ day, numbered })}
        </span>
        <span
          className="text-muted-foreground font-mono text-xs tabular-nums empty:hidden"
          data-slot="list-row-trailing"
        >
          {day.minutes !== null && day.minutes > 0 ? formatDuration(day.minutes) : null}
        </span>
        <span
          className="text-muted-foreground basis-full pt-0.5 text-xs"
          data-slot="list-row-description"
        >
          {parts}
          {/* Unbroken from " ·" on, so a wrapped line never starts or ends on the dot. */}
          {count && <span className="whitespace-nowrap">{` · ${count}`}</span>}
        </span>
      </span>
    </li>
  );
}

/** The row that opens the days: its title names them, its value counts their questions. */
export function useExamFormatRow(): { title: string; trailing: string | null } | null {
  const { exam } = useExamScreen();
  const title = useFormatTitle(exam.format.length);
  const questionCount = useExamQuestionCount();

  const questions = exam.format
    .flatMap((day) => day.parts)
    .reduce((sum, part) => sum + (part.written ? 0 : (part.questions ?? 0)), 0);

  return exam.format.length > 0
    ? { title, trailing: questions > 0 ? questionCount(questions) : null }
    : null;
}

export function ExamFormatList() {
  const { exam } = useExamScreen();

  return (
    <ListGroup as="ul" data-slot="exam-format">
      {exam.format.map((day) => (
        <DayRow day={day} key={day.day} numbered={exam.format.length > 1} />
      ))}
    </ListGroup>
  );
}
