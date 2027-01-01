"use client";

import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { type OfferedLessons } from "@zoonk/learn/ready-lessons/ready-lessons-context";
import { ReadyLessonsProvider } from "@zoonk/learn/ready-lessons/ready-lessons-sheet";
import { type ReactNode } from "react";
import { getReadyLessonHref } from "../../lib/lessons/lesson-origin";
import { readReadyLessonsAction } from "../../lib/ready-lessons/ready-lessons-action";

/** The lessons a page offers to play now; with a goal, a lesson played comes back to it. */
export function ReadyLessons({
  children,
  lessons,
  origin,
}: Pick<Parameters<typeof getReadyLessonHref>[0], "origin"> & {
  children: ReactNode;
  lessons: OfferedLessons;
}) {
  const goalId = typeof origin === "string" ? undefined : origin.goalId;
  const language = useAppLocale();

  return (
    <ReadyLessonsProvider
      {...lessons}
      hrefOf={(lessonId) => getReadyLessonHref({ lessonId, origin })}
      read={(input) => readReadyLessonsAction({ ...input, goalId, language })}
    >
      {children}
    </ReadyLessonsProvider>
  );
}
