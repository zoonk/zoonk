import "server-only";
import { type LanguageLessonContent } from "@zoonk/ai/tasks/language/language-lesson";
import { prisma } from "@zoonk/db";
import { revalidateCourseContent } from "../../../cache/revalidate-course-content";
import { getLibraryLessonCacheTag } from "../../../cache/tags";
import { type LibraryProvenance, toProvenanceData } from "../../_utils/library-rows";
import { toStepData } from "../../lessons/_utils/step-data";
import { startLessonVersion } from "../../lessons/lesson-versions";
import { STEP_CONTRACT_VERSION } from "../../steps/contract/step-contract";
import { type LanguageStepToSave } from "./language-lesson-steps";

type SaveLanguageLessonInput = {
  content: LanguageLessonContent;
  lessonId: string;
  provenance: LibraryProvenance;
  sentenceIds: readonly string[];
  skillId: string | null;
  steps: readonly LanguageStepToSave[];
  wordIds: readonly string[];
  workflowRunId: string;
};

function toLessonWords({ content, lessonId, provenance, wordIds }: SaveLanguageLessonInput) {
  return content.words.flatMap((word, position) => {
    const wordId = wordIds[position];

    return wordId
      ? [
          {
            distractors: word.distractors,
            lessonId,
            note: word.note,
            position,
            pronunciation: word.pronunciation,
            pronunciationTip: word.tip,
            translation: word.translation,
            wordId,
            ...toProvenanceData(provenance),
          },
        ]
      : [];
  });
}

function toLessonSentences({
  content,
  lessonId,
  provenance,
  sentenceIds,
}: SaveLanguageLessonInput) {
  return content.sentences.flatMap((sentence, position) => {
    const sentenceId = sentenceIds[position];

    return sentenceId
      ? [
          {
            distractors: sentence.distractors,
            explanation: sentence.explanation,
            lessonId,
            position,
            sentenceId,
            translation: sentence.translation,
            translationDistractors: sentence.translationDistractors,
            ...toProvenanceData(provenance),
          },
        ]
      : [];
  });
}

export async function saveLanguageLesson(input: SaveLanguageLessonInput): Promise<boolean> {
  const { content, lessonId, provenance, skillId, steps, workflowRunId } = input;

  const saved = await prisma.transaction(async (tx) => {
    const claimed = await tx.orm.public.Lesson.where({
      contentRunId: workflowRunId,
      contentStatus: "running",
      id: lessonId,
    }).updateAndCount({
      contentStatus: "completed",
      sentenceOrdersAttempts: 0,
      summary: { ideas: content.summary.map((text) => ({ text })) },
    });

    if (claimed === 0) {
      return false;
    }

    const [version] = await Promise.all([
      startLessonVersion(tx, lessonId),
      tx.orm.public.LessonWord.where({ lessonId }).deleteAndCount(),
      tx.orm.public.LessonSentence.where({ lessonId }).deleteAndCount(),
    ]);

    await Promise.all([
      tx.orm.public.LessonWord.createAndCount(toLessonWords(input)),
      tx.orm.public.LessonSentence.createAndCount(toLessonSentences(input)),
      tx.orm.public.Step.createAndCount(
        steps.map((step, position) => ({
          ...toStepData({
            content: step.content,
            contractVersion: STEP_CONTRACT_VERSION,
            kind: step.kind,
            position,
            provenance,
            sentenceId: step.sentenceId,
            skillId,
            wordId: step.wordId,
          }),
          lessonId,
          position,
          version,
        })),
      ),
    ]);

    return true;
  });

  if (saved) {
    revalidateCourseContent([getLibraryLessonCacheTag(lessonId)]);
  }

  return saved;
}
