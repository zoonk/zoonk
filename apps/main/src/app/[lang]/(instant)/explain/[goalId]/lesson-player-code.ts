import { type LessonPlayerClient } from "@/app/[lang]/(instant)/learn/[lessonId]/lesson-player-client";
import { createSharedImport } from "@zoonk/utils/shared-import";

export const importLessonPlayer = createSharedImport<{
  LessonPlayerClient: typeof LessonPlayerClient;
}>();

export function preloadLessonPlayer() {
  void importLessonPlayer(
    () => import("@/app/[lang]/(instant)/learn/[lessonId]/lesson-player-client"),
  ).catch(
    // oxlint-disable-next-line zoonk/no-silent-catch -- A preload that failed loads again when the lesson opens, which shows its own failure.
    () => null,
  );
}
