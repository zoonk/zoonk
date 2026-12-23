import { prisma } from "@zoonk/db";
import { getLessonCountry } from "../../content-country";
import { stepsPlayableBy } from "../../lessons/lesson-versions";
import { parseStepContent } from "../../steps/contract/step-contract";
import { type AnswerExplanationTarget } from "../answer-explanations";
import { parseItemContent } from "../item-content";

export type OpenAnswerContext = {
  /** The question is private, so its explanation is too. */
  isPrivate: boolean;
  country: string | null;
  /** A language goal's question happens where this language is spoken. */
  targetLanguage: string | null;
  acceptedAnswers: string[];
  context: string | null;
  keyPoints: string[];
  language: string;
  question: string;
  sampleAnswer: string;
  /** The row's content as stored, which a new explanation is saved against. */
  storedContent: unknown;
};

async function getItemContext(itemId: string): Promise<OpenAnswerContext | null> {
  const item = await prisma.item.findUnique({
    include: { skill: { select: { country: true, targetLanguage: true, visibility: true } } },
    where: { id: itemId },
  });

  if (!item) {
    return null;
  }

  const parsed = parseItemContent({ content: item.content, format: item.format });

  if (parsed.format !== "typed" && parsed.format !== "spoken") {
    return null;
  }

  return {
    ...parsed.content,
    country: item.skill.country,
    isPrivate: item.teamOnly || item.skill.visibility === "private",
    language: item.language,
    storedContent: item.content,
    targetLanguage: item.skill.targetLanguage,
  };
}

async function getStepContext({
  stepId,
  userId,
}: {
  stepId: string;
  userId: string;
}): Promise<OpenAnswerContext | null> {
  const step = await prisma.step.findFirst({
    include: {
      lesson: {
        select: {
          homeChapter: { select: { homeCourse: { select: { country: true } } } },
          language: true,
          targetLanguage: true,
          visibility: true,
        },
      },
      skill: { select: { country: true } },
    },
    where: { id: stepId, kind: "typedAnswer", ...stepsPlayableBy(userId) },
  });

  if (!step) {
    return null;
  }

  const content = parseStepContent("typedAnswer", step.content);

  return {
    acceptedAnswers: content.acceptedAnswers ?? [],
    context: content.context ?? null,
    country: getLessonCountry({ course: step.lesson.homeChapter?.homeCourse, skill: step.skill }),
    isPrivate: step.lesson.visibility === "private",
    keyPoints: content.keyPoints,
    language: step.lesson.language,
    question: content.question,
    sampleAnswer: content.sampleAnswer,
    storedContent: step.content,
    targetLanguage: step.lesson.targetLanguage,
  };
}

/** Use stored questions and keys, never client-supplied context: explanations are shared with later learners. */
export function getOpenAnswerContext({
  target,
  userId,
}: {
  target: AnswerExplanationTarget;
  userId: string;
}): Promise<OpenAnswerContext | null> {
  return "itemId" in target
    ? getItemContext(target.itemId)
    : getStepContext({ stepId: target.stepId, userId });
}
