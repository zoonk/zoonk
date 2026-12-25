import "server-only";
import { type Goal, db, matching, sameAs, tables } from "@zoonk/db";
import { interleave } from "@zoonk/utils/interleave";
import { inLearnerScript } from "../../language/reading-script/_utils/learner-script";
import { MINUTES_PER_REVIEW } from "../../learner/review-load";
import { findPlayableStepRows, getAnswerSkillId } from "../../lesson-player/_utils/lesson-rows";
import { CURRENT_STEPS } from "../../library/lessons/lesson-versions";
import { loadLessonReplays } from "../../mistakes/mistake-replay";
import { getPlanTopics, getPracticeLabels } from "../../sessions/_utils/practice-blocks";
import { toMinutes } from "../../sessions/block-minutes";
import { toBlockPayload } from "../../sessions/block-payload";
import { type PracticeBlock, getBlockPracticeQuestions } from "./block-practice";
import {
  type TaughtStep,
  pickLanguageQuestions,
  writeLanguageQuestions,
} from "./language-questions";
import { loadTaughtWordBoard } from "./load-word-board";
import { type PathFacts } from "./path-facts";

async function loadMissedStepIds({
  stepIds,
  userId,
}: {
  stepIds: readonly string[];
  userId: string;
}): Promise<Set<string | null>> {
  const missed = await db
    .selectDistinct({ stepId: tables.attempts.stepId })
    .from(tables.attempts)
    .where(
      matching.attempts({
        fromLesson: true,
        isCorrect: false,
        stepId: { in: [...stepIds] },
        userId,
      }),
    );

  return new Set(missed.map((attempt) => attempt.stepId));
}

async function loadTaughtSteps({
  goal: { language, targetLanguage, userId },
  lessonIds,
}: {
  goal: Goal;
  lessonIds: readonly string[];
}): Promise<TaughtStep[]> {
  const steps = await db.query.steps.findMany({
    columns: { id: true, lessonId: true },
    orderBy: { position: "asc" },
    where: {
      kind: { in: ["fillBlank", "listening", "matchColumns", "reading", "translation"] },
      lesson: { language, setAsideAt: { isNull: true }, targetLanguage: sameAs(targetLanguage) },
      lessonId: { in: [...lessonIds] },
      ...CURRENT_STEPS,
    },
  });

  const stepIds = steps.map((step) => step.id);

  const [rows, missed] = await Promise.all([
    findPlayableStepRows({ stepIds, userId }),
    loadMissedStepIds({ stepIds, userId }),
  ]);

  const replays = await loadLessonReplays(rows);

  const ordered = lessonIds.flatMap((lessonId) =>
    steps.filter((step) => step.lessonId === lessonId),
  );

  const taught = ordered.flatMap(({ id, lessonId }) => {
    const step = replays.get(id)?.[0]?.step;
    const lesson = rows.find((row) => row.id === id)?.lesson;

    const skillId = getAnswerSkillId({
      lessonSkillIds: lesson?.skills.map((skill) => skill.skillId) ?? [],
      stepSkillId: step?.skillId ?? null,
    });

    return step && "exercise" in step && skillId
      ? [{ language, lessonId, missed: missed.has(id), skillId, step }]
      : [];
  });

  const shown = await inLearnerScript(
    taught.map(({ step }) => step),
    { fresh: true, language: targetLanguage, userId },
  );

  return taught.map((asked, index) => ({ ...asked, shown: shown[index] ?? asked.step }));
}

function listLessonWords(steps: readonly TaughtStep[]) {
  const [first] = steps;

  const missed = new Set(
    steps.flatMap(({ missed: isMissed, step }) =>
      isMissed && step.exercise.word ? [step.exercise.word.id] : [],
    ),
  );

  return (first?.shown.exercise.vocabularyOptions ?? []).flatMap((shown) => {
    const stored = first?.step.exercise.vocabularyOptions.find((word) => word.id === shown.id);

    return stored
      ? [
          {
            left: shown.word,
            missed: missed.has(stored.id),
            right: shown.translation,
            storedMeaning: stored.translation,
            wordId: stored.id,
          },
        ]
      : [];
  });
}

async function loadBoard({ goal, steps }: { goal: Goal; steps: readonly TaughtStep[] }) {
  const { language, targetLanguage, userId } = goal;
  const [first] = steps;

  if (!first || !targetLanguage) {
    return null;
  }

  const words = interleave(
    [...Map.groupBy(steps, (taught) => taught.lessonId).values()].map((lesson) =>
      listLessonWords(lesson),
    ),
  );

  return loadTaughtWordBoard({
    goal: { language, targetLanguage, userId },
    skillId: first.skillId,
    words: [...words.filter((word) => word.missed), ...words.filter((word) => !word.missed)],
  });
}

/**
 * A language block's practice, made of what its lessons taught and written by no one: a match board
 * of their words, then their own sentences, blanks and letters as choices. It's kept whole in its
 * block once it starts. Null when the lessons hold nothing to ask.
 */
export async function buildLanguagePractice({
  facts,
  goal,
  lessonIds,
}: {
  facts: Pick<PathFacts, "graph" | "settings" | "today">;
  goal: Goal;
  lessonIds: readonly string[];
}): Promise<PracticeBlock | null> {
  const steps = lessonIds.length > 0 ? await loadTaughtSteps({ goal, lessonIds }) : [];
  const wordBoard = await loadBoard({ goal, steps });
  const matched = new Set(wordBoard?.pairs.map((pair) => pair.wordId));

  const questions = pickLanguageQuestions({
    count: getBlockPracticeQuestions(facts) - Number(wordBoard !== null),
    questions: writeLanguageQuestions(steps).filter(
      ({ wordId }) => !wordId || !matched.has(wordId),
    ),
  }).map(({ question }) => question);

  const itemIds = [...(wordBoard ? [wordBoard.id] : []), ...questions.map(({ id }) => id)];
  const asked = [...(wordBoard ? [wordBoard] : []), ...questions];

  if (itemIds.length === 0) {
    return null;
  }

  return {
    estimatedMinutes: toMinutes(itemIds.length * MINUTES_PER_REVIEW),
    payload: toBlockPayload({
      itemIds,
      ...(wordBoard && { wordBoard }),
      ...(questions.length > 0 && { lessonQuestions: questions }),
      skillIds: [...new Set(asked.map(({ skillId }) => skillId))],
      ...getPracticeLabels({ items: asked, topics: getPlanTopics({ goal, graph: facts.graph }) }),
    }),
  };
}
