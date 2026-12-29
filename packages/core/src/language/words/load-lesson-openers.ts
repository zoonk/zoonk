import "server-only";
import { type Goal, db, jsonAt } from "@zoonk/db";
import { isSameLanguage } from "@zoonk/utils/languages";
import { getDateInTimeZone, getStartOfLocalDay } from "@zoonk/utils/time-zone";
import { type LearnerScope } from "../../learner/_utils/learner-scope";
import { getAnswerTimeZone } from "../../learner/_utils/owned-goal";
import { type PlayableLibraryStep } from "../../lesson-player/playable-lesson";
import { BROUGHT_BACK_BY } from "../../mistakes/practice-answer";
import { inLearnerScript } from "../reading-script/_utils/learner-script";
import { loadReturningLines } from "./load-returning-lines";
import { loadReturningScreens } from "./load-returning-screens";
import { orderDueWords, pickReturningLines } from "./pick-returning-lines";

const MAX_OPENERS = 3;

/** So a lesson opened again after its first openers were answered doesn't start with three more. */
async function countAnsweredOpeners({
  lessonId,
  since,
  userId,
}: {
  lessonId: string;
  since: Date;
  userId: string;
}): Promise<number> {
  const answers = await db.query.attempts.findMany({
    columns: { stepId: true },
    where: {
      RAW: (row) => jsonAt(row.answer, [BROUGHT_BACK_BY]).eq(lessonId),
      answeredAt: { gte: since },
      userId,
    },
  });

  return new Set(answers.map((answer) => answer.stepId)).size;
}

/**
 * The learner's own due words, as screens of lessons they finished, to play before this lesson's
 * first. Internal: `learner` comes from the session, and `goal` is the one they're on.
 */
export async function loadLessonOpeners({
  goal,
  learner,
  lesson: { id: lessonId, language, targetLanguage },
  now,
}: {
  goal: Goal | null;
  learner: LearnerScope;
  lesson: { id: string; language: string; targetLanguage: string | null };
  now: Date;
}): Promise<PlayableLibraryStep[]> {
  if (!targetLanguage || isSameLanguage({ learnerLanguage: language, targetLanguage })) {
    return [];
  }

  const { userId } = learner;
  const timeZone = getAnswerTimeZone({ goal });
  const today = getDateInTimeZone({ date: now, timeZone });

  const due = await db.query.learnerWords.findMany({
    where: { dueOn: { lte: today }, language: targetLanguage, userId },
  });

  if (due.length === 0) {
    return [];
  }

  const since = getStartOfLocalDay({ localDate: today, timeZone });
  const words = orderDueWords({ today, words: due });

  const [answered, lines] = await Promise.all([
    countAnsweredOpeners({ lessonId, since, userId }),
    loadReturningLines({
      activeGoal: goal,
      before: since,
      exceptLessonId: lessonId,
      language,
      learner,
      targetLanguage,
      words,
    }),
  ]);

  const seed = `openers:${userId}:${today.toISOString()}`;

  const screens = await loadReturningScreens({
    lines: pickReturningLines({ count: MAX_OPENERS - answered, lines, seed, words }),
    seed,
    userId,
  });

  return inLearnerScript(
    screens.map((screen) => screen.shown),
    { language: targetLanguage, userId },
  );
}
