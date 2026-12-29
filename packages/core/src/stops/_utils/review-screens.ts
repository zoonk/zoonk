import "server-only";
import { type Goal, db } from "@zoonk/db";
import { getStartOfLocalDay } from "@zoonk/utils/time-zone";
import { loadReturningLines } from "../../language/words/load-returning-lines";
import { loadReturningScreens } from "../../language/words/load-returning-screens";
import { orderReviewWords } from "../../language/words/pick-returning-lines";
import { type BlockScreen } from "../../sessions/block-payload";
import { type PathFacts } from "./path-facts";

/** A word comes up twice at most, each time in another kind of screen. */
const TIMES_EACH = 2;

/** The screens a language Review of the day plays, fewer than `count` when there aren't enough. */
export async function loadReviewScreens({
  count,
  facts: { timeZone, today },
  goal,
}: {
  count: number;
  facts: PathFacts;
  goal: Goal;
}): Promise<Omit<BlockScreen, "itemId">[]> {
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

  const screens = await loadReturningScreens({
    count,
    lines,
    seed: `review:${goal.id}:${today.toISOString()}`,
    timesEach: TIMES_EACH,
    userId,
    words,
  });

  return screens.map(({ builds, lesson, skillId }) => ({
    ...(builds && { builds }),
    lesson,
    skillId,
  }));
}

/** Each screen in the place of one of the block's questions. */
export function takePlaces(
  itemIds: readonly string[],
  screens: readonly Omit<BlockScreen, "itemId">[],
): BlockScreen[] {
  return itemIds.flatMap((itemId, index) => {
    const screen = screens[index];
    return screen ? [{ ...screen, itemId }] : [];
  });
}
