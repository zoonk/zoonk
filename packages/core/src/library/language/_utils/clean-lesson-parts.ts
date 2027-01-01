import { type LanguageLessonContent } from "@zoonk/ai/tasks/language/language-lesson";
import { repairPlainText } from "@zoonk/ai/tasks/language/learner-text";
import { normalizeDistractorKey, sanitizeDistractors } from "@zoonk/utils/distractors";
import { uniqueBy } from "@zoonk/utils/unique-by";
import {
  cleanAlsoRight,
  cleanOptional,
  cleanPlainLine,
  cleanProse,
  cleanText,
} from "./clean-lesson-text";

export function cleanMoments({
  moments = [],
}: LanguageLessonContent): LanguageLessonContent["moments"] {
  return moments
    .map((item) => ({
      ...item,
      ...cleanAlsoRight(item),
      answer: cleanText(item.answer),
      feedback: cleanProse(item.feedback),
      moment: cleanPlainLine(item.moment),
    }))
    .filter((item) => item.answer && item.feedback && item.moment);
}

export function cleanNames({ names }: LanguageLessonContent): LanguageLessonContent["names"] {
  return (
    names && {
      forms: names.forms.map((form) => cleanText(form)).filter(Boolean),
      learner: cleanOptional(names.learner),
      other: cleanOptional(names.other),
    }
  );
}

export function cleanPassage({ passage }: LanguageLessonContent): LanguageLessonContent["passage"] {
  if (!passage) {
    return null;
  }

  const answer = cleanText(passage.answer);

  const cleaned = {
    answer,
    distractors: sanitizeDistractors({
      distractors: passage.distractors.map((value) => repairPlainText(value)),
      input: answer,
      shape: "any",
    }),
    feedback: cleanProse(passage.feedback),
    question: cleanText(passage.question),
    text: cleanText(passage.text),
    translation: cleanText(passage.translation),
  };

  return cleaned.distractors.length > 0 && Object.values(cleaned).every((value) => value.length > 0)
    ? cleaned
    : null;
}

export function cleanWriting({ writing }: LanguageLessonContent): LanguageLessonContent["writing"] {
  if (!writing) {
    return null;
  }

  const answers = uniqueBy(
    writing.answers.map(cleanText).filter((answer) => normalizeDistractorKey(answer)),
    (answer) => normalizeDistractorKey(answer),
  );

  return {
    answers,
    keyPoints: writing.keyPoints.map(cleanProse).filter(Boolean),
    prompt: cleanText(writing.prompt),
    romanization: cleanOptional(writing.romanization ?? null),
  };
}

export function cleanRewrites({
  rewrites = [],
}: LanguageLessonContent): LanguageLessonContent["rewrites"] {
  return rewrites
    .map(({ answers, keyPoints, prompt }) => ({
      answers: answers.map((answer) => cleanText(answer)).filter(Boolean),
      keyPoints: keyPoints.map((point) => cleanProse(point)).filter(Boolean),
      prompt: cleanText(prompt),
    }))
    .filter(
      ({ answers, keyPoints, prompt }) => prompt && answers.length > 0 && keyPoints.length > 0,
    );
}

export function cleanKeyLines({
  keyLines = [],
}: LanguageLessonContent): LanguageLessonContent["keyLines"] {
  return keyLines
    .map(({ line, use }) => ({ line: cleanText(line), use: cleanPlainLine(use) }))
    .filter(({ line, use }) => line && use);
}
