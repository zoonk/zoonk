import "server-only";
import { db } from "@zoonk/db";
import { type LearnerScope } from "../../learner/_utils/learner-scope";
import { type LessonStepAnswer } from "../../lesson-player/contract";
import { type PlayableLibraryStep } from "../../lesson-player/playable-lesson";
import { createWordFinder } from "./line-recall";
import { loadReturningLines } from "./load-returning-lines";
import { recognizesLine } from "./pick-returning-lines";

function getRecognizedLine(step: PlayableLibraryStep, answer: LessonStepAnswer): string | null {
  if (!("exercise" in step) || answer.kind !== step.kind) {
    return null;
  }

  const { content, sentence, word } = step.exercise;

  switch (answer.kind) {
    case "listening":
      return sentence?.sentence ?? null;
    case "translation":
      return word?.word ?? null;
    case "fillBlank":
      return "answers" in content ? content.answers.join(" ") : null;
    case "matchColumns":
    case "multipleChoice":
    case "reading":
    case "reply":
      return null;
    default:
      return answer satisfies never;
  }
}

/**
 * The learned words a choice brought back that no screen of the learner's lessons has them make.
 * Recognizing one is all they can do, so it moves on instead of coming back every day.
 */
export async function findRecognizedWords({
  answer,
  learner,
  lesson: { language, targetLanguage },
  now,
  step,
}: {
  answer: LessonStepAnswer;
  learner: LearnerScope;
  lesson: { language: string; targetLanguage: string | null };
  now: Date;
  step: PlayableLibraryStep;
}): Promise<string[]> {
  const line = getRecognizedLine(step, answer);

  if (!line || !targetLanguage) {
    return [];
  }

  const words = await db.query.learnerWords.findMany({
    columns: { id: true, text: true },
    where: { language: targetLanguage, userId: learner.userId },
  });

  const held = createWordFinder({ language: targetLanguage, words })(line);

  const lines = await loadReturningLines({
    before: now,
    language,
    learner,
    targetLanguage,
    words: held,
  });

  const made = new Set(
    lines.filter(({ form }) => !recognizesLine(form)).flatMap(({ wordIds }) => [...wordIds]),
  );

  return held.map((word) => word.id).filter((id) => !made.has(id));
}
