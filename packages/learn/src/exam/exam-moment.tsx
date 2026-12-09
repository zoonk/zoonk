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

type Moment = Pick<
  ExamMomentView,
  | "checklist"
  | "day"
  | "examName"
  | "mocksTaken"
  | "prepared"
  | "resultReported"
  | "sessionsDone"
  | "stage"
  | "tools"
>;

function useWorkLine(moment: Moment): string {
  const t = useExtracted();

  return moment.mocksTaken > 0
    ? t(
        "{days, plural, =0 {# days} one {# day} other {# days}} of study and {mocks, plural, one {# mock exam} other {# mock exams}} done.",
        { days: moment.sessionsDone, mocks: moment.mocksTaken },
      )
    : t("{days, plural, =0 {# days} one {# day} other {# days}} of study done.", {
        days: moment.sessionsDone,
      });
}

type MomentCopy = { body: string; icon: LucideIcon; lead: string | null; title: string };

export function useExamMomentCopy(moment: Moment): MomentCopy | null {
  const t = useExtracted();
  const work = useWorkLine(moment);

  switch (moment.stage) {
    case "dayBefore":
      return {
        body: work,
        icon: MoonIcon,
        lead: null,
        title: t("{exam} is tomorrow", { exam: moment.examName }),
      };
    case "examDay":
      return {
        body: work,
        icon: CalendarHeartIcon,
        lead: moment.prepared ? t("You've prepared for this.") : null,
        title: t("{exam} is today", { exam: moment.examName }),
      };
    case "afterExam":
      return moment.resultReported
        ? null
        : {
            body: t("Add your official result when it comes out."),
            icon: MessageCircleQuestionIcon,
            lead: null,
            title: t("How did it go?"),
          };
    case "finalStretch":
      return null;
    default:
      return moment.stage satisfies never;
  }
}

export function ExamMomentDay({ moment }: { moment: Moment }) {
  const dayText = useExamDayText();
  const day = moment.stage === "afterExam" ? null : moment.day;

  return day && <p className="text-compact font-mono font-medium tabular-nums">{dayText(day)}</p>;
}

/** What the learner has done, for the paragraph under the moment's title. */
export function ExamMomentBody({ copy }: { copy: MomentCopy }) {
  return (
    <>
      {copy.lead && <span className="text-foreground">{copy.lead} </span>}
      {copy.body}
    </>
  );
}
