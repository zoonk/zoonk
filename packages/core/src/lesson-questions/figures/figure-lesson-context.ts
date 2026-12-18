import "server-only";
import { prisma } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { isSituationStep } from "../../lesson-player/lesson-run";
import { CURRENT_STEPS } from "../../library/lessons/lesson-versions";

type Row = { content: unknown; id: string; kind: Parameters<typeof isSituationStep>[0]["kind"] };

const LATER_IDEA_LENGTH = 400;

function isDecision(step: Row): boolean {
  if (step.kind === "simulation") {
    const { content } = step;
    return isJsonObject(content) && isJsonObject(content.screen) && content.screen.kind === "run";
  }

  const situation = isJsonObject(step.content) ? step.content.situation : null;
  return isSituationStep(step) && isJsonObject(situation) && situation.replays === undefined;
}

function decisionPrompt(content: unknown): string | null {
  if (!isJsonObject(content)) {
    return null;
  }

  const { prompt, question, situation } = content;
  const text = typeof question === "string" ? question : prompt;

  if (typeof text === "string") {
    return text;
  }

  const beats = isJsonObject(situation) ? situation.beats : null;
  const [first] = Array.isArray(beats) ? beats : [];
  return isJsonObject(first) && typeof first.prompt === "string" ? first.prompt : null;
}

function idea(content: unknown): string | null {
  if (!isJsonObject(content) || typeof content.text !== "string") {
    return null;
  }

  const title = typeof content.title === "string" ? `${content.title}: ` : "";
  return `- ${title}${content.text.slice(0, LATER_IDEA_LENGTH)}`;
}

/**
 * Where a lesson screen sits against its situation's decision. A screen before the decision gets
 * the decision with its key and the ideas taught after it, which a figure of that screen must keep
 * to itself; any other screen gets nulls.
 */
export async function readFigureLessonContext(stepId: string) {
  const step = await prisma.step.findUnique({ select: { lessonId: true }, where: { id: stepId } });

  const steps: Row[] = step
    ? await prisma.step.findMany({
        orderBy: { position: "asc" },
        select: { content: true, id: true, kind: true },
        where: { lessonId: step.lessonId, ...CURRENT_STEPS },
      })
    : [];

  const index = steps.findIndex((row) => row.id === stepId);
  const decisionIndex = steps.findIndex((row) => isDecision(row));
  const decision = steps[decisionIndex];

  if (index === -1 || !decision || index >= decisionIndex) {
    return { decision: null, decisionPrompt: null, laterIdeas: null };
  }

  const later = steps
    .slice(decisionIndex + 1)
    .filter((row) => row.kind === "explanation" || row.kind === "workedExample")
    .flatMap((row) => idea(row.content) ?? []);

  return {
    decision: JSON.stringify(decision.content),
    decisionPrompt: decisionPrompt(decision.content),
    laterIdeas: later.length > 0 ? later.join("\n") : null,
  };
}
