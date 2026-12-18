import "server-only";
import { drawFigure } from "@zoonk/ai/tasks/tutor/draw-figure";
import { type DrawnForm } from "@zoonk/ai/tasks/tutor/goal-tutor-cards";
import { prisma } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { toUsageClaimTarget } from "../../entitlements/_utils/usage-claim-target";
import { claimUsageFor } from "../../entitlements/claim-usage";
import { type ExploreActivityContent } from "../../library/activities/activity-templates";
import { type ActivityIssue } from "../../library/activities/define-activity-template";
import { validateExploreActivity } from "../../library/activities/validate-activity";
import { describeFigureTemplate, isDrawnForm, toFigureContent } from "./figure-template";

/** Enough of what the validator found for a model to fix it, without flooding the prompt. */
const MAX_PROBLEMS = 12;

type FigureProvenance = {
  generatedAt: string;
  model: string;
  promptVersion: string;
  runId: string;
};

export type FigureTry =
  | { status: "gone" }
  | { content: ExploreActivityContent; provenance: FigureProvenance; status: "valid" }
  | { fields: unknown; problems: ActivityIssue[]; status: "invalid" };

function readScreen(content: unknown): { text: string; title: string | null } | null {
  if (!isJsonObject(content)) {
    return null;
  }

  const { text, title } = content;

  if (typeof text === "string") {
    return { text, title: typeof title === "string" ? title : null };
  }

  return { text: JSON.stringify(content), title: null };
}

const stepSelect = {
  content: true,
  lesson: { select: { language: true, title: true, visibility: true } },
} as const;

type Screen = { stepId: string; userId: string; form: DrawnForm; goalId: string };

async function screenFigure({ stepId, userId, form, goalId }: Screen) {
  const step = await prisma.step.findUnique({ select: stepSelect, where: { id: stepId } });
  return step ? { brief: null, form, goalId, language: step.lesson.language, step, userId } : null;
}

async function answerFigure(figureId: string, repairing: boolean) {
  const figure = await prisma.tutorFigure.findUnique({
    select: {
      brief: true,
      form: true,
      question: { select: { goal: { select: { id: true, language: true } } } },
      status: true,
      step: { select: stepSelect },
      userId: true,
    },
    where: { id: figureId },
  });

  if (!figure || figure.status !== "drawing" || !isDrawnForm(figure.form)) {
    return null;
  }

  const { brief, form, question, step, userId } = figure;

  if (!repairing) {
    const targetId = toUsageClaimTarget(`tutor-figure:${figureId}`);
    const claim = await claimUsageFor({ kind: "assist", targetId, userId });

    if (claim.status !== "allowed") {
      return null;
    }
  }

  return {
    brief,
    form,
    goalId: question.goal?.id,
    language: question.goal?.language ?? step?.lesson.language ?? "en",
    step,
    userId,
  };
}

export async function drawTutorFigure(
  input: ({ figureId: string } | { screen: Screen }) & {
    earlier?: { fields: unknown; problems: ActivityIssue[] };
  },
): Promise<FigureTry> {
  const { earlier } = input;

  const figure =
    "screen" in input
      ? await screenFigure(input.screen)
      : await answerFigure(input.figureId, Boolean(earlier));

  if (!figure) {
    return { status: "gone" };
  }

  const { brief, form, goalId, language, step, userId } = figure;

  const { data, provenance } = await drawFigure({
    analytics: {
      contentScope: brief === null && step?.lesson.visibility === "public" ? "shared" : "personal",
      distinctId: userId,
      goalId,
    },
    brief,
    earlier: earlier?.fields,
    language,
    lessonTitle: step?.lesson.title ?? null,
    libraryInput: step?.lesson.visibility === "public",
    problems: earlier?.problems,
    screen: step ? readScreen(step.content) : null,
    template: describeFigureTemplate(form),
  });

  const checked = validateExploreActivity(toFigureContent({ fields: data.fields, form }));

  if (!checked.ok) {
    return {
      fields: data.fields,
      problems: checked.issues.slice(0, MAX_PROBLEMS),
      status: "invalid",
    };
  }

  return {
    content: checked.content,
    provenance: {
      generatedAt: new Date().toISOString(),
      model: provenance.model,
      promptVersion: provenance.promptVersion,
      runId: provenance.runId,
    },
    status: "valid",
  };
}

/** Saves the checked figure, or marks it failed so its card goes on without it. */
export async function finishTutorFigure({
  figureId,
  result,
}: {
  figureId: string;
  result: FigureTry | { status: "failed" };
}): Promise<void> {
  const where = { id: figureId, status: "drawing" as const };

  if (result.status !== "valid") {
    await prisma.tutorFigure.updateMany({ data: { status: "failed" }, where });
    return;
  }

  const { content, provenance } = result;

  await prisma.tutorFigure.updateMany({
    data: {
      ...provenance,
      content,
      generatedAt: new Date(provenance.generatedAt),
      status: "ready",
    },
    where,
  });
}
