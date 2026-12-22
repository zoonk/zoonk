"use client";

import { ReportProblemItem } from "@zoonk/learn/feedback/report-problem-item";
import { type LessonPlayerProviderProps } from "@zoonk/player/lesson/lesson-player-provider";

export const LESSON_FEEDBACK_SLOTS: NonNullable<LessonPlayerProviderProps["slots"]> = {
  reportMenuItem: (target) => <ReportProblemItem screen="lesson-step" target={target} />,
};
