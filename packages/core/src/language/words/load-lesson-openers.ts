import "server-only";
import { type Goal, db, jsonAt } from "@zoonk/db";
import { isSameLanguage } from "@zoonk/utils/languages";
import { getDateInTimeZone, getStartOfLocalDay } from "@zoonk/utils/time-zone";
import { type LearnerScope } from "../../learner/_utils/learner-scope";
import { getAnswerTimeZone } from "../../learner/_utils/owned-goal";
import { type PlayableLibraryStep } from "../../lesson-player/playable-lesson";
import { BROUGHT_BACK_BY } from "../../mistakes/practice-answer";
import { addDays } from "../../plans/path/plan-date";
import { inLearnerScript } from "../reading-script/_utils/learner-script";
import { loadReturningLines } from "./load-returning-lines";
import { loadReturningScreens } from "./load-returning-screens";
import { orderDueWords, orderWordsTaughtToday } from "./pick-returning-lines";

const MAX_OPENERS = 3;

/** With nothing due, as on a first day, the next lesson goes on from the last with two of its lines. */
const MAX_FROM_TODAY = 2;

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
 * The learner's own due words, or the ones they were taught earlier today when none is, as screens
 * of lessons they finished, to play before this lesson's first. Internal: `learner` comes from the session, and `goal` is the one they're on.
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

  const learned = await db.query.learnerWords.findMany({
    where: { dueOn: { lte: addDays(today, 1) }, language: targetLanguage, userId },
  });

  const due = orderDueWords({ today, words: learned });
  const isAnyDue = due.length > 0;
  const words = isAnyDue ? due : orderWordsTaughtToday({ today, words: learned });

  if (words.length === 0) {
    return [];
  }

  const since = getStartOfLocalDay({ localDate: today, timeZone });

  const [answered, lines] = await Promise.all([
    countAnsweredOpeners({ lessonId, since, userId }),
    loadReturningLines({
      activeGoal: goal,
      ...(isAnyDue && { before: since }),
      exceptLessonId: lessonId,
      language,
      learner,
      targetLanguage,
      words,
    }),
  ]);

  const seed = `openers:${userId}:${today.toISOString()}`;

  const screens = await loadReturningScreens({
    count: (isAnyDue ? MAX_OPENERS : MAX_FROM_TODAY) - answered,
    lines,
    seed,
    userId,
    words,
  });

  return inLearnerScript(
    screens.map((screen) => screen.shown),
    { language: targetLanguage, userId },
  );
}
