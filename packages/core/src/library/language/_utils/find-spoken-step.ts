import "server-only";
import { withTaughtWordings } from "../../../language/words/taught-wordings";
import { findPlayableStepRow, getAnswerSkillId } from "../../../lesson-player/_utils/lesson-rows";
import { loadPlayableSteps } from "../../../lesson-player/_utils/load-playable-steps";
import { type MistakeReplay } from "../../../mistakes/mistake-replay";

export async function findSpokenStep({
  covered,
  stepId,
  userId,
}: {
  /** The line was asked from memory, so a miss comes back in the notebook from memory too. */
  covered: boolean;
  stepId: string;
  userId: string;
}) {
  const row = await findPlayableStepRow({ stepId, userId });

  if (!row || row.kind !== "spokenAnswer") {
    return null;
  }

  const [step] = await withTaughtWordings({
    languages: row.lesson,
    lessonIds: [row.lessonId],
    steps: await loadPlayableSteps({ lesson: row.lesson, metBefore: covered, rows: [row] }),
    userId,
  });

  if (step?.kind !== "spokenAnswer") {
    return null;
  }

  const { content } = step;

  const replay: MistakeReplay = {
    kind: "lesson",
    lesson: {
      language: row.lesson.language,
      lessonId: row.lessonId,
      level: row.lesson.level,
      step,
      targetLanguage: row.lesson.targetLanguage,
    },
  };

  return {
    content,
    id: step.id,
    learnerLanguage: row.lesson.language,
    lessonId: row.lessonId,
    level: row.lesson.level,
    listening: step.listening,
    replay,
    retiredAt: row.retiredAt,
    romanization: content.romanization,
    sentenceId: row.sentenceId,
    skillId: getAnswerSkillId(row),
    storedContent: row.content,
    targetLanguage: content.language,
    targetText: content.targetText,
    wordId: row.wordId,
  };
}

export type SpokenStep = NonNullable<Awaited<ReturnType<typeof findSpokenStep>>>;
