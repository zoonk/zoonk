import { createSharedImport } from "@zoonk/utils/shared-import";
import { type LessonPlayerClient } from "../lesson/lesson-player-client";

export const importLessonPlayer = createSharedImport<{
  LessonPlayerClient: typeof LessonPlayerClient;
}>();

export function preloadLessonPlayer() {
  void importLessonPlayer(() => import("../lesson/lesson-player-client")).catch(
    // oxlint-disable-next-line zoonk/no-silent-catch -- A preload that failed loads again when the lesson opens, which shows its own failure.
    () => null,
  );
}
