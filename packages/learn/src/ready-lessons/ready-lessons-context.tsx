"use client";

import { type ReadyLessonsPage } from "@zoonk/core/catalog/ready-lesson-contract";
import { type ReactNode, createContext, use } from "react";

export type ReadyLessonsRead = (input: {
  cursor?: string;
  query?: string;
}) => Promise<ReadyLessonsPage | null>;

type ReadyLessonsValue = {
  /** Read with the page, so the sheet opens on its rows at once. */
  firstPage: ReadyLessonsPage;
  /** Opens a lesson on a page that knows where it was opened from, so its end leads back there. */
  hrefOf: (lessonId: string) => string;
  /** The next page, or a search; null when it couldn't be read. */
  read: ReadyLessonsRead;
};

const ReadyLessonsContext = createContext<ReadyLessonsValue | null>(null);

export function ReadyLessonsProvider({
  children,
  ...value
}: ReadyLessonsValue & { children: ReactNode }) {
  return <ReadyLessonsContext value={value}>{children}</ReadyLessonsContext>;
}

/** Null where no lesson is ready in the learner's language, so nothing offers one. */
export function useReadyLessons(): ReadyLessonsValue | null {
  const value = use(ReadyLessonsContext);
  return value && value.firstPage.lessons.length > 0 ? value : null;
}
