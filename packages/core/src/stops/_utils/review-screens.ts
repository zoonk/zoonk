import "server-only";
import { type Goal, db } from "@zoonk/db";
import { getStartOfLocalDay } from "@zoonk/utils/time-zone";
import { loadReturningLines } from "../../language/words/load-returning-lines";
import { loadReturningScreens } from "../../language/words/load-returning-screens";
import {
  type ReturningLine,
  orderReviewWords,
  pickReturningLines,
} from "../../language/words/pick-returning-lines";
import { type BlockScreen } from "../../sessions/block-payload";
import { type PathFacts } from "./path-facts";

/** A word comes up twice at most, each time in another kind of screen. */
const TIMES_EACH = 2;

/** The lines a language Review of the day brings back, fewer than `count` when there aren't enough. */
export async function pickReviewLines({
  count,
  facts: { timeZone, today },
  goal,
}: {
  count: number;
  facts: PathFacts;
  goal: Goal;
}): Promise<ReturningLine[]> {
  const { language, organizationId, targetLanguage, userId } = goal;

  if (goal.kind !== "language" || !targetLanguage) {
    return [];
  }

  const learned = await db.query.learnerWords.findMany({
    where: { language: targetLanguage, userId },
  });

  const words = orderReviewWords({ today, words: learned });

  const lines = await loadReturningLines({
    activeGoal: goal,
    before: getStartOfLocalDay({ localDate: today, timeZone }),
    language,
    learner: { ...(organizationId && { organizationId }), userId },
    targetLanguage,
    words,
  });

  return pickReturningLines({
    count,
    lines,
    seed: `review:${goal.id}:${today.toISOString()}`,
    timesEach: TIMES_EACH,
    words,
  });
}

/** The picked lines' screens, each in the place of one of the block's questions. */
export async function toBlockScreens({
  itemIds,
  lines,
  userId,
}: {
  itemIds: readonly string[];
  lines: readonly ReturningLine[];
  userId: string;
}): Promise<BlockScreen[]> {
  const screens = await loadReturningScreens({ lines, seed: "", userId });

  return screens.flatMap(({ builds, lesson, skillId }, index) => {
    const itemId = itemIds[index];
    return itemId ? [{ ...(builds && { builds }), itemId, lesson, skillId }] : [];
  });
}
