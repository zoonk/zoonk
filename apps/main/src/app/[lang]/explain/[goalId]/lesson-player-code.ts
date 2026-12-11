import { type LessonPlayerClient } from "@/app/[lang]/learn/[lessonId]/lesson-player-client";
import { withFullStyles } from "@zoonk/ui/page-styles/full-styles";
import { createSharedImport } from "@zoonk/utils/shared-import";

export const importLessonPlayer = createSharedImport<{
  LessonPlayerClient: typeof LessonPlayerClient;
}>();

export function preloadLessonPlayer() {
  void importLessonPlayer(
    withFullStyles(() => import("@/app/[lang]/learn/[lessonId]/lesson-player-client")),
  ).catch(
    // oxlint-disable-next-line zoonk/no-silent-catch -- A preload that failed loads again when the lesson opens, which shows its own failure.
    () => null,
  );
}
