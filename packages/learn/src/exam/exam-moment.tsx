"use client";

import { type ExamMomentView } from "@zoonk/core/exams/view/exam-view-contract";
import {
  CalendarHeartIcon,
  type LucideIcon,
  MessageCircleQuestionIcon,
  MoonIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { useExamDayText } from "./exam-labels";

/** Says only what was done: a zero would read as a shortfall the night before. */
function useWorkLine(moment: ExamMomentView): string | null {
  const t = useExtracted();
  const days = moment.sessionsDone;
  const mocks = moment.mocksTaken;

  if (days > 0 && mocks > 0) {
    return t(
      "{days, plural, =0 {# days} one {# day} other {# days}} of study and {mocks, plural, one {# mock exam} other {# mock exams}} done.",
      { days, mocks },
    );
  }

  if (days > 0) {
    return t("{days, plural, =0 {# days} one {# day} other {# days}} of study done.", { days });
  }

  if (mocks > 0) {
    return t("{mocks, plural, one {# mock exam} other {# mock exams}} done.", { mocks });
  }

  return null;
}

type MomentCopy = { body: string | null; icon: LucideIcon; title: string };

export function useExamMomentCopy(moment: ExamMomentView): MomentCopy {
  const t = useExtracted();
  const work = useWorkLine(moment);

  switch (moment.stage) {
    case "dayBefore":
      return {
        body: work,
        icon: MoonIcon,
        title: t("{exam} is tomorrow", { exam: moment.examName }),
      };
    case "examDay":
      return {
        body: work,
        icon: CalendarHeartIcon,
        title: t("{exam} is today", { exam: moment.examName }),
      };
    case "afterExam":
      return {
        body: t("Add your official result when it comes out."),
        icon: MessageCircleQuestionIcon,
        title: t("How did it go?"),
      };
    default:
      return moment.stage satisfies never;
  }
}

export function ExamMomentDay({ moment }: { moment: ExamMomentView }) {
  const dayText = useExamDayText();
  const day = moment.stage === "afterExam" ? null : moment.day;

  return day && <p className="text-compact font-mono font-medium tabular-nums">{dayText(day)}</p>;
}
