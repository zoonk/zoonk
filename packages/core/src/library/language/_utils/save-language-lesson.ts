import "server-only";
import { type LanguageLessonContent } from "@zoonk/ai/tasks/language/language-lesson";
import { db, eq, matching, tables } from "@zoonk/db";
import { revalidateCourseContent } from "../../../cache/revalidate-course-content";
import { getLibraryLessonCacheTag } from "../../../cache/tags";
import { type LibraryProvenance, toProvenanceData } from "../../_utils/library-rows";
import { getLessonOutlineCacheTags } from "../../chapters/chapter-cache-tags";
import { toStepData } from "../../lessons/_utils/step-data";
import { startLessonVersion } from "../../lessons/lesson-versions";
import { isSameText } from "./grammar-tip";
import { type LanguageStepToSave } from "./language-lesson-steps";
import { computesRomanization } from "./romanization";

type SaveLanguageLessonInput = {
  content: LanguageLessonContent;
  lessonId: string;
  provenance: LibraryProvenance;
  sentenceIds: readonly string[];
  skillId: string | null;
  steps: readonly LanguageStepToSave[];
  targetLanguage: string;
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
            // Nobody arranges the words of a lesson's text, so it has no other orders to accept.
            ...(sentence.sentence === content.passage?.text ? { ordersOwedAt: null } : {}),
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

/**
 * What the lesson ends on: each new word and what the learner now says it for, or a scene's lines.
 * A word in a script they're still learning has its reading; Serbian's is the reader's own choice.
 */
function toLessonMap({
  content,
  targetLanguage,
}: Pick<SaveLanguageLessonInput, "content" | "targetLanguage">) {
  const toLabel = (text: string, romanization?: string | null) =>
    romanization && !computesRomanization(targetLanguage) ? `${text} (${romanization})` : text;

  const words = content.words.map(({ romanization, translation, use, word }) => ({
    label: toLabel(word, romanization),
    text: use ?? translation,
  }));

  const lines = (content.keyLines ?? []).map(({ line, use }) => ({
    label: toLabel(
      line,
      content.sentences.find(({ sentence }) => isSameText(sentence, line))?.romanization,
    ),
    text: use,
  }));

  const ideas = [...words, ...lines];
  return ideas.length > 0 ? { ideas } : null;
}

export async function saveLanguageLesson(input: SaveLanguageLessonInput): Promise<boolean> {
  const { content, lessonId, provenance, skillId, steps, workflowRunId } = input;

  const outlineTags = await getLessonOutlineCacheTags(lessonId);

  const saved = await db.transaction(async (tx) => {
    const claimed = await tx
      .update(tables.lessons)
      .set({
        contentStatus: "completed",
        description: content.description,
        sentenceOrdersAttempts: 0,
        summary: toLessonMap({ content, targetLanguage: input.targetLanguage }),
      })
      .where(
        matching.lessons({ contentRunId: workflowRunId, contentStatus: "running", id: lessonId }),
      );

    if (!claimed.rowCount) {
      return false;
    }

    const [version] = await Promise.all([
      startLessonVersion(tx, lessonId),
      tx.delete(tables.lessonWords).where(eq(tables.lessonWords.lessonId, lessonId)),
      tx.delete(tables.lessonSentences).where(eq(tables.lessonSentences.lessonId, lessonId)),
    ]);

    const words = toLessonWords(input);
    const sentences = toLessonSentences(input);

    if (words.length > 0) {
      await tx.insert(tables.lessonWords).values(words);
    }

    if (sentences.length > 0) {
      await tx.insert(tables.lessonSentences).values(sentences);
    }

    if (steps.length > 0) {
      await tx
        .insert(tables.steps)
        .values(
          steps.map((step, position) => ({
            ...toStepData({
              content: step.content,
              kind: step.kind,
              provenance,
              sentenceId: step.sentenceId,
              skillId,
              wordId: step.wordId,
            }),
            lessonId,
            position,
            version,
          })),
        );
    }

    return true;
  });

  if (saved) {
    revalidateCourseContent([getLibraryLessonCacheTag(lessonId), ...outlineTags]);
  }

  return saved;
}
