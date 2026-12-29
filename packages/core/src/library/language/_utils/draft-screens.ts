import { type LanguageLessonActivities } from "@zoonk/ai/tasks/language/language-lesson";
import { readStageRules } from "@zoonk/ai/tasks/language/language-lesson-stage";
import { cleanLanguageActivities } from "./clean-language-lesson";
import { buildLanguageActivities } from "./language-lesson-activities";
import { type LanguageLessonInputs } from "./language-lesson-inputs";
import { withPickedReplies } from "./pick-wrong-options";
import { type StoredLanguageLesson, taughtSentences } from "./published-language-lesson";

/**
 * The written screens as the lesson would show them, with a beginner's extra tiles picked from it.
 */
export function prepareDraftScreens({
  inputs: { targetLanguage, writerInput },
  lesson,
  written,
}: {
  inputs: LanguageLessonInputs;
  lesson: StoredLanguageLesson;
  written: LanguageLessonActivities;
}) {
  const taught = taughtSentences(lesson);
  const { chapterLines = [], chapterWords = [] } = writerInput;
  const { picksWrongOptions } = readStageRules(writerInput);

  const cleaned = cleanLanguageActivities(written, targetLanguage);

  const built = buildLanguageActivities({
    content: {
      ...cleaned,
      conversation: picksWrongOptions
        ? withPickedReplies({
            conversation: cleaned.conversation,
            lines: [...taught.map(({ sentence }) => sentence.sentence), ...chapterLines],
            words: [...lesson.words.map(({ word }) => word.word), ...chapterWords],
          })
        : cleaned.conversation,
      sentences: taught.map(({ sentence, ...row }) => ({
        ...row,
        ...sentence,
        speakingPrompt: null,
      })),
    },
    targetLanguage,
  });

  const dropped = Object.entries(built).flatMap(([template, { issues }]) =>
    issues.length > 0 ? [`The ${template} was left out: ${issues.join("; ")}`] : [],
  );

  const activities = {
    ...(built.conversation.content ? { conversation: built.conversation.content } : {}),
    ...(built.patternTable.content ? { patternTable: built.patternTable.content } : {}),
  };

  const byText = new Map(taught.map((row) => [row.sentence.sentence, row.sentenceId]));
  const sentenceRef = (text: string) => byText.get(text) ?? text;

  const newSentences = (activities.conversation ?? []).flatMap(({ sentence }) =>
    byText.has(sentence.sentence)
      ? []
      : [
          {
            distractors: sentence.distractors,
            explanation: sentence.explanation,
            sentence: { romanization: sentence.romanization, sentence: sentence.sentence },
            sentenceId: sentence.sentence,
            translation: sentence.translation,
            translationDistractors: sentence.translationDistractors,
          },
        ],
  );

  return { activities, dropped, newSentences, sentenceRef, taught };
}
