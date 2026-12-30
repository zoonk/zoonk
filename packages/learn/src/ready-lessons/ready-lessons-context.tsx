"use client";

import { type ReadyLessonsPage } from "@zoonk/core/catalog/ready-lesson-contract";
import { type DrawerHandle } from "@zoonk/ui/components/drawer";
import { createContext, use } from "react";

export type ReadyLessonsRead = (input: {
  cursor?: string;
  query?: string;
}) => Promise<ReadyLessonsPage | null>;

export type ReadyLessonsOffer = {
  /** Read with the page, so the sheet opens on its rows at once. */
  firstPage: ReadyLessonsPage;
  /** Opens a lesson on a page that knows where it was opened from, so its end leads back there. */
  hrefOf: (lessonId: string) => string;
  /** The next page, or a search; null when it couldn't be read. */
  read: ReadyLessonsRead;
};

export type ReadyLessonsSheetControl = {
  handle: DrawerHandle<ReadyLessonsOffer>;
  /** The button on the page that opens it; null once its wait took it away. */
  opener: React.RefObject<HTMLButtonElement | null>;
};

export const ReadyLessonsContext = createContext<
  (ReadyLessonsOffer & { sheet: ReadyLessonsSheetControl }) | null
>(null);

/** Null where no lesson is ready in the learner's language, so nothing offers one. */
export function useReadyLessons() {
  const value = use(ReadyLessonsContext);
  return value && value.firstPage.lessons.length > 0 ? value : null;
}
