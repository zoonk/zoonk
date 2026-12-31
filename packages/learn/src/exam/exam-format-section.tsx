"use client";

import { type ExamFormatDay } from "@zoonk/core/exams/view/exam-view-contract";
import { FactSegments } from "@zoonk/ui/components/fact-segments";
import { useExtracted } from "next-intl";
import { ListGroup } from "../_components/list-group";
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

/** How long the day lasts and how many questions it asks: "5 h 30 min long · 90 questions". */
function useDayFacts() {
  const t = useExtracted();
  const questionCount = useExamQuestionCount();
  const formatDuration = useFormatDuration();

  return (day: ExamFormatDay): string[] => {
    const questions = day.parts.reduce(
      (sum, part) => sum + (part.written ? 0 : (part.questions ?? 0)),
      0,
    );

    return [
      day.minutes !== null && day.minutes > 0
        ? t({
            description: "[duration] How long an exam day lasts, beside its date and start time",
            message: "{time} long",
            values: { time: formatDuration(day.minutes) },
          })
        : null,
      questions > 0 ? questionCount(questions) : null,
    ].filter((fact) => fact !== null);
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

    const date =
      dated && startTime
        ? t({
            description: "[date-and-time] An exam day's date, then the time it starts.",
            message: "{date} at {time}",
            values: { date: dated, time: formatTimeOfDay(startTime) },
          })
        : dated || t("Date to be confirmed");

    return numbered ? (
      <FactSegments facts={[{ content: date, key: day.day.toString() }]} lead={number} />
    ) : (
      date
    );
  };
}

function DayRow({ day, numbered }: { day: ExamFormatDay; numbered: boolean }) {
  const dayTitle = useDayTitle();
  const dayFacts = useDayFacts();
  const facts = dayFacts(day);
  const papers = [...new Set(day.parts.map((part) => part.name))];

  return (
    <li className="py-2.5">
      <span className="text-compact block font-medium" data-slot="list-row-title">
        {dayTitle({ day, numbered })}
      </span>
      <span className="text-muted-foreground block pt-0.5 text-xs" data-slot="list-row-description">
        {facts.length > 0 && <FactSegments facts={facts} />}
        {papers.map((paper) => (
          <span className="block" key={paper}>
            {paper}
          </span>
        ))}
      </span>
    </li>
  );
}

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
