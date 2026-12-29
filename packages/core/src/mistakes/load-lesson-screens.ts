import "server-only";
import { withTaughtWordings } from "../language/words/taught-wordings";
import { findPlayableStepRows, getAnswerSkillId } from "../lesson-player/_utils/lesson-rows";
import { type LessonReplay, loadLessonReplays } from "./mistake-replay";

export type LessonScreen = {
  /** The screen as its lesson stores it. */
  lesson: LessonReplay;
  /** What an answer to it trains. */
  skillId: string | null;
};

/**
 * One language's lesson screens to play outside their lessons, by their id. One that can't be shown
 * any more is missing.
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
  const loaded = await loadLessonReplays(rows, { metBefore });
  const replays = rows.flatMap((row) => loaded.get(row.id)?.[0] ?? []);
  const [first] = replays;

  if (!first) {
    return new Map();
  }

  const steps = await withTaughtWordings({
    languages: first,
    lessonIds: replays.map((replay) => replay.lessonId),
    steps: replays.map((replay) => replay.step),
    userId,
  });

  const byStep = new Map(
    replays.map((replay, index) => [
      replay.step.id,
      { ...replay, step: steps[index] ?? replay.step },
    ]),
  );

  return new Map(
    rows.flatMap((row) => {
      const lesson = byStep.get(row.id);
      return lesson ? [[row.id, { lesson, skillId: getAnswerSkillId(row) }] as const] : [];
    }),
  );
}
