"use client";

import { type ReadyLessonsPage } from "@zoonk/core/catalog/ready-lesson-contract";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { ReadyLessonsProvider } from "@zoonk/learn/ready-lessons/ready-lessons-context";
import { type ReactNode } from "react";
import { getReadyLessonHref } from "../../lib/lessons/lesson-origin";
import { readReadyLessonsAction } from "../../lib/ready-lessons/ready-lessons-action";

/** The lessons a page offers to play now; with a goal, a lesson played comes back to it. */
export function ReadyLessons({
  children,
  firstPage,
  origin,
}: Pick<Parameters<typeof getReadyLessonHref>[0], "origin"> & {
  children: ReactNode;
  firstPage: ReadyLessonsPage;
}) {
  const goalId = typeof origin === "string" ? undefined : origin.goalId;
  const language = useAppLocale();

  return (
    <ReadyLessonsProvider
      firstPage={firstPage}
      hrefOf={(lessonId) => getReadyLessonHref({ lessonId, origin })}
      read={(input) => readReadyLessonsAction({ ...input, goalId, language })}
    >
      {children}
    </ReadyLessonsProvider>
  );
}
