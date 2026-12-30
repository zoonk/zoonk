import "server-only";
import { type Goal, asc, db, sameAs } from "@zoonk/db";
import { seededShuffle } from "@zoonk/utils/seeded-random";
import { getStartOfLocalDay } from "@zoonk/utils/time-zone";
import { inLearnerScript } from "../../language/reading-script/_utils/learner-script";
import { CURRENT_STEPS } from "../../library/lessons/lesson-versions";
import { loadLessonScreens } from "../../mistakes/load-lesson-screens";
import { type PathItem } from "../../plans/path/path-item";
import { type LessonQuestion } from "../../sessions/block-payload";
import {
  type TaughtStep,
  pickLanguageQuestions,
  writeLanguageQuestions,
} from "./language-questions";
import { type PathFacts } from "./path-facts";

/** Enough lessons to fill a Review with room to vary it. */
const REVIEWED_LESSONS = 6;

/** A lesson the learner has open, which only taught them the screens they've been past. */
export type ReachedScreens = { lessonId: string; stepIds: ReadonlySet<string> };

export function isScreenMet({
  reached,
  step,
}: {
  reached: ReachedScreens | null;
  step: { id: string; lessonId: string };
}): boolean {
  return step.lessonId !== reached?.lessonId || reached.stepIds.has(step.id);
}

async function loadTaughtSteps({
  goal: { language, targetLanguage, userId },
  lessonIds,
  reached,
}: {
  goal: Goal;
  lessonIds: readonly string[];
  reached: ReachedScreens | null;
}): Promise<TaughtStep[]> {
  const steps = await db.query.steps.findMany({
    columns: { id: true, lessonId: true },
    orderBy: (row) => [asc(row.lessonId), asc(row.position)],
    where: {
      kind: { in: ["fillBlank", "listening", "matchColumns", "reading", "translation"] },
      lesson: { language, setAsideAt: { isNull: true }, targetLanguage: sameAs(targetLanguage) },
      lessonId: { in: [...lessonIds] },
      ...CURRENT_STEPS,
    },
  });

  const met = steps.filter((step) => isScreenMet({ reached, step }));
  const screens = await loadLessonScreens({ stepIds: met.map((step) => step.id), userId });

  const taught = met.flatMap(({ id, lessonId }) => {
    const { lesson, skillId } = screens.get(id) ?? {};
    const step = lesson?.step;

    return step && "exercise" in step && skillId ? [{ language, lessonId, skillId, step }] : [];
  });

  const shown = await inLearnerScript(
    taught.map(({ step }) => step),
    { fresh: true, language: targetLanguage, userId },
  );

  return taught.map((asked, index) => ({ ...asked, shown: shown[index] ?? asked.step }));
}

/** The finished lessons on the most forgotten topics first, and today's last. */
function listReviewedLessons({
  facts: { items, timeZone, today },
  reviewed,
}: {
  facts: PathFacts;
  reviewed: readonly string[];
}): string[] {
  const todayStart = getStartOfLocalDay({ localDate: today, timeZone });

  const isToday = ({ completedAt }: PathItem) => completedAt !== null && completedAt >= todayStart;

  const placeOf = ({ skillId }: PathItem) => {
    const place = reviewed.indexOf(skillId ?? "");
    return place === -1 ? reviewed.length : place;
  };

  return items
    .filter((item) => item.status === "done" && item.lessonId)
    .toSorted((a, b) => Number(isToday(a)) - Number(isToday(b)) || placeOf(a) - placeOf(b))
    .flatMap((item) => item.lessonId ?? [])
    .slice(0, REVIEWED_LESSONS);
}

/**
 * Lessons' own screens as choices, written by no one. `seed` decides which come first, so asking
 * about the same lessons again brings others.
 */
export async function loadLessonQuestions({
  count,
  exceptWordIds = new Set(),
  goal,
  lessonIds,
  reached = null,
  seed,
}: {
  count: number;
  exceptWordIds?: ReadonlySet<string>;
  goal: Goal;
  lessonIds: readonly string[];
  /** Set when one of the lessons isn't finished. */
  reached?: ReachedScreens | null;
  seed: string;
}): Promise<LessonQuestion[]> {
  const written = writeLanguageQuestions(
    await loadTaughtSteps({ goal, lessonIds, reached }),
  ).filter(({ wordId }) => !wordId || !exceptWordIds.has(wordId));

  return pickLanguageQuestions({ count, questions: seededShuffle(written, seed) }).map(
    ({ question }) => question,
  );
}

/**
 * A language Review's questions, made of what the learner's finished lessons taught and written by
 * no one: their own sentences, blanks, words and letters as choices. The day decides which of a
 * lesson's come first, so the next Review of the same lesson asks others.
 */
export async function loadLanguageReview({
  count,
  exceptWordIds,
  facts,
  goal,
  reviewed,
}: {
  count: number;
  /** Words the board already asks. */
  exceptWordIds: ReadonlySet<string>;
  facts: PathFacts;
  goal: Goal;
  /** The skills to ask about, in order. */
  reviewed: readonly string[];
}): Promise<LessonQuestion[]> {
  const lessonIds = goal.kind === "language" ? listReviewedLessons({ facts, reviewed }) : [];

  if (lessonIds.length === 0 || count <= 0) {
    return [];
  }

  return loadLessonQuestions({
    count,
    exceptWordIds,
    goal,
    lessonIds,
    seed: `${goal.id}:${facts.today.toISOString()}`,
  });
}
