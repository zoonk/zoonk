"use client";

import { type ReadyLessonsPage } from "@zoonk/core/catalog/ready-lesson-contract";
import { type Allowance } from "@zoonk/core/entitlements/contract";
import { type DrawerHandle } from "@zoonk/ui/components/drawer";
import { createContext, use } from "react";
import { findShownAllowance } from "../_components/allowance-item";
import { useLiveLimit } from "../_components/live-limit";

export type ReadyLessonsRead = (input: {
  cursor?: string;
  query?: string;
}) => Promise<ReadyLessonsPage | null>;

/** Read with the page, so its row is right and the sheet opens on its lessons at once. */
export type OfferedLessons = {
  /** What the learner has left to start them with; null for a visitor. */
  allowance: Pick<Allowance, "items" | "tier" | "unfinishedLesson"> | null;
  firstPage: ReadyLessonsPage;
};

export type ReadyLessonsOffer = OfferedLessons & {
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

/**
 * Null where no lesson is ready in the learner's language, so nothing offers one. At their `limit`
 * a learner can only go on with the lesson they left, when there is one.
 */
export function useReadyLessons() {
  const lessons = use(ReadyLessonsContext);
  const allowance = lessons?.allowance ?? null;
  const shown = findShownAllowance({ allowance, guests: true, kind: "lessonStart" });
  const limit = useLiveLimit(shown?.limit ?? null);

  return lessons && lessons.firstPage.lessons.length > 0
    ? {
        ...lessons,
        left: shown && !shown.limit ? shown.allowance : null,
        limit,
        unfinished: limit && allowance ? allowance.unfinishedLesson : null,
      }
    : null;
}

/** Whether one of the ready lessons is theirs to play now. */
export function usePlaysReadyLessons(): boolean {
  const lessons = useReadyLessons();
  return lessons !== null && (lessons.limit === null || lessons.unfinished !== null);
}
