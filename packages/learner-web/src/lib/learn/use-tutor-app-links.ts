"use client";

import { type LessonTutorConfig } from "@zoonk/player/lesson/lesson-player-types";
import { useOpenMissionBlock } from "../session/use-mission-links";

type TutorAppLinks = NonNullable<LessonTutorConfig["navigation"]["appLinks"]>;

export function useTutorAppLinks(): TutorAppLinks {
  const openBlock = useOpenMissionBlock();
  return { openBlock };
}
