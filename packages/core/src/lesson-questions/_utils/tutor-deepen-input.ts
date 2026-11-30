import "server-only";
import { prisma } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { type OpenDeepening, getPlanEditLesson } from "../../plans/_utils/deepen-request";
import { parsePlanChangePayload } from "../../plans/_utils/plan-change-payload";
import { type PlanContext } from "../../plans/_utils/plan-context";
import { type findAnsweringQuestion } from "./answering-question";

export type AnsweringQuestion = NonNullable<Awaited<ReturnType<typeof findAnsweringQuestion>>>;

async function loadOpenDeepening({
  context,
  threadId,
}: {
  context: PlanContext;
  threadId: string;
}): Promise<OpenDeepening | undefined> {
  const latest = await prisma.lessonQuestion.findFirst({
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: { planChange: { select: { id: true, payload: true, status: true } } },
    where: { planChange: { planId: context.plan.id }, threadId },
  });

  const change = latest?.planChange;

  if (change?.status !== "proposed" && change?.status !== "declined") {
    return undefined;
  }

  const operation = parsePlanChangePayload(change.payload).operations.find(
    (entry) => entry.kind === "deepenTopic",
  );

  return operation && { id: change.id, operation, status: change.status };
}

export async function loadTutorDeepenInput({
  answering,
  context,
}: {
  answering: AnsweringQuestion;
  context: PlanContext;
}) {
  const { question, subject } = answering;

  const step =
    question.libraryStepId && subject.kind === "lesson"
      ? await prisma.step.findFirst({
          select: { content: true, skillId: true },
          where: { id: question.libraryStepId, lessonId: subject.lesson.id },
        })
      : null;

  const content = step?.content;
  const title = isJsonObject(content) ? (content.title ?? content.heading) : null;

  const [lesson, open] = await Promise.all([
    subject.kind === "lesson"
      ? getPlanEditLesson({
          context,
          lessonId: subject.lesson.id,
          stepSkillId: step?.skillId,
          stepTopic: typeof title === "string" ? title : null,
        })
      : undefined,
    loadOpenDeepening({ context, threadId: question.thread.id }),
  ]);

  return { lesson, open };
}
