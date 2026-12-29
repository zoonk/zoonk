import "server-only";
import { findPlayableStepRows, getAnswerSkillId } from "../lesson-player/_utils/lesson-rows";
import { type MistakeLessonReplay, loadLessonReplays } from "./mistake-replay";

export type LessonScreen = {
  /** The screen as its lesson stores it. */
  lesson: MistakeLessonReplay;
  /** What an answer to it trains. */
  skillId: string | null;
};

/**
 * Lessons' screens to play outside them, by their id. One that can't be shown any more is missing.
 */
export async function loadLessonScreens({
  metBefore,
  stepIds,
  userId,
}: {
  /** The learner met every line in a lesson they finished. */
  metBefore?: boolean;
  stepIds: readonly string[];
  userId: string;
}): Promise<ReadonlyMap<string, LessonScreen>> {
  const rows = await findPlayableStepRows({ stepIds, userId });
  const replays = await loadLessonReplays(rows, { metBefore });

  return new Map(
    rows.flatMap((row) => {
      const lesson = replays.get(row.id)?.[0];
      return lesson ? [[row.id, { lesson, skillId: getAnswerSkillId(row) }] as const] : [];
    }),
  );
}
