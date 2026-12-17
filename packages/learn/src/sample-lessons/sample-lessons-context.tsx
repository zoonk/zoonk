"use client";

import { type SampleLesson } from "@zoonk/core/catalog/sample-lesson-contract";
import { type ReactNode, createContext, use } from "react";

type SampleLessonsValue = {
  /** Opens a lesson on a page that knows where it was opened from, so its end leads back there. */
  hrefOf: (lessonId: string) => string;
  lessons: readonly SampleLesson[];
};

const SampleLessonsContext = createContext<SampleLessonsValue | null>(null);

export function SampleLessonsProvider({
  children,
  ...value
}: SampleLessonsValue & { children: ReactNode }) {
  return <SampleLessonsContext value={value}>{children}</SampleLessonsContext>;
}

/** `except` is the language the learner already asked to learn: their own lesson 1 is coming. */
export function useSampleLessons(except?: string | null): readonly SampleLesson[] {
  const lessons = use(SampleLessonsContext)?.lessons ?? [];
  return except ? lessons.filter(({ course }) => course.targetLanguage !== except) : lessons;
}

/** Where a row opens its lesson, or null outside a provider. */
export function useSampleLessonHref(): ((lessonId: string) => string) | null {
  return use(SampleLessonsContext)?.hrefOf ?? null;
}
