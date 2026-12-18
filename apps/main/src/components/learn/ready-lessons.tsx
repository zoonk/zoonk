"use client";

import { getReadyLessonHref } from "@/lib/public/public-hrefs";
import { readReadyLessonsAction } from "@/lib/ready-lessons/ready-lessons-action";
import { type ReadyLessonsPage } from "@zoonk/core/catalog/ready-lesson-contract";
import { ReadyLessonsProvider } from "@zoonk/learn/ready-lessons/ready-lessons-context";
import { type ReactNode } from "react";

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

  return (
    <ReadyLessonsProvider
      firstPage={firstPage}
      hrefOf={(lessonId) => getReadyLessonHref({ lessonId, origin })}
      read={(input) => readReadyLessonsAction({ ...input, goalId })}
    >
      {children}
    </ReadyLessonsProvider>
  );
}
