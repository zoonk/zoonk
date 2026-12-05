"use client";

import { type DayStep } from "../session/session-types";
import { useExtraLabel } from "../syllabus/use-extra-label";
import { useTodayScreen } from "./today-context";

/** The subject a lesson belongs to, or that the exam doesn't test it. */
export function useBlockSubject() {
  const extraLabel = useExtraLabel();
  const { today } = useTodayScreen();

  return (block: DayStep): string | null =>
    block.subjectExtra
      ? extraLabel({
          document: today.goal.examDocument,
          hasNotice: block.subjectExtra === "notice",
        })
      : block.subject;
}
