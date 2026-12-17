"use client";

import { getSampleLessonHref } from "@/lib/public/public-hrefs";
import { SampleLessonsProvider } from "@zoonk/learn/sample-lessons/sample-lessons-context";
import { type ComponentProps, type ReactNode } from "react";

export function TryLessons({
  children,
  lessons,
  origin,
}: Pick<ComponentProps<typeof SampleLessonsProvider>, "lessons"> &
  Pick<Parameters<typeof getSampleLessonHref>[0], "origin"> & { children: ReactNode }) {
  return (
    <SampleLessonsProvider
      hrefOf={(lessonId) => getSampleLessonHref({ lessonId, origin })}
      lessons={lessons}
    >
      {children}
    </SampleLessonsProvider>
  );
}
