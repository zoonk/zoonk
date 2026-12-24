import { type Filter } from "@zoonk/db";
import { CURRENT_STEPS } from "./lesson-versions";

export const MAX_LESSONS_PER_REGENERATION = 25;

export type LessonRegenerationFilter = { model?: string | null; promptVersion?: string | null };

export function getLessonRegenerationWhere({ model, promptVersion }: LessonRegenerationFilter) {
  return {
    contentStatus: "completed",
    specStatus: "completed",
    steps: {
      ...CURRENT_STEPS,
      ...(model ? { model } : {}),
      ...(promptVersion ? { promptVersion } : {}),
    },
  } satisfies Filter<"lessons">;
}
