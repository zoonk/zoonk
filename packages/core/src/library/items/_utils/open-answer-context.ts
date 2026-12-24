import { prisma, related } from "@zoonk/db";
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
  const item = await prisma.orm.public.Item.where({ id: itemId })
    .include("skill", (skillRow) => skillRow.select("country", "targetLanguage", "visibility"))
    .first();

  if (!item) {
    return null;
  }

  const parsed = parseItemContent({ content: item.content, format: item.format });

  if (parsed.format !== "typed" && parsed.format !== "spoken") {
    return null;
  }

  const skill = related(item.skill);

  return {
    ...parsed.content,
    country: skill.country,
    isPrivate: item.teamOnly || skill.visibility === "private",
    language: item.language,
    storedContent: item.content,
    targetLanguage: skill.targetLanguage,
  };
}

async function getStepContext({
  stepId,
  userId,
}: {
  stepId: string;
  userId: string;
}): Promise<OpenAnswerContext | null> {
  const step = await prisma.orm.public.Step.where(stepsPlayableBy(userId))
    .where({ id: stepId, kind: "typedAnswer" })
    .include("lesson", (lessonRow) =>
      lessonRow
        .select("language", "targetLanguage", "visibility")
        .include("homeChapter", (homeChapter) =>
          homeChapter
            .select("id")
            .include("homeCourse", (homeCourse) => homeCourse.select("country")),
        ),
    )
    .include("skill", (skill) => skill.select("country"))
    .first();

  if (!step) {
    return null;
  }

  const content = parseStepContent("typedAnswer", step.content);
  const lesson = related(step.lesson);

  return {
    acceptedAnswers: content.acceptedAnswers ?? [],
    context: content.context ?? null,
    country: getLessonCountry({ course: lesson.homeChapter?.homeCourse, skill: step.skill }),
    isPrivate: lesson.visibility === "private",
    keyPoints: content.keyPoints,
    language: lesson.language,
    question: content.question,
    sampleAnswer: content.sampleAnswer,
    storedContent: step.content,
    targetLanguage: lesson.targetLanguage,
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
