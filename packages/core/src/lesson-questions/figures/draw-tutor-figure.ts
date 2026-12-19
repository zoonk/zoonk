import "server-only";
import { checkScreenFigure } from "@zoonk/ai/tasks/tutor/check-screen-figure";
import { drawFigure } from "@zoonk/ai/tasks/tutor/draw-figure";
import { prisma } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { toUsageClaimTarget } from "../../entitlements/_utils/usage-claim-target";
import { claimUsageFor } from "../../entitlements/claim-usage";
import { type ActivityIssue } from "../../library/activities/define-activity-template";
import { type FigureContent } from "../teaching-change-contract";
import { describeFigureAtStart } from "./figure-at-start";
import { describeFigureTemplate, isDrawnForm, validateFigure } from "./figure-template";

const MAX_PROBLEMS = 12;

type FigureProvenance = {
  generatedAt: string;
  model: string;
  promptVersion: string;
  runId: string;
};

export type FigureTry =
  | { status: "gone" }
  | { content: FigureContent; provenance: FigureProvenance; status: "valid" }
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
  id: true,
  lesson: { select: { language: true, title: true, visibility: true } },
} as const;

async function readFigure(figureId: string) {
  const figure = await prisma.tutorFigure.findUnique({
    select: {
      form: true,
      question: { select: { teachingChange: true } },
      status: true,
      step: { select: stepSelect },
      userId: true,
    },
    where: { id: figureId },
  });

  const change = figure?.question.teachingChange;

  if (!figure?.step || !change || figure.status !== "drawing" || !isDrawnForm(figure.form)) {
    return null;
  }

  const { step, userId, form } = figure;
  const screen = readScreen(step.content);

  if (!screen) {
    return null;
  }

  return {
    analytics: { contentScope: "personal" as const, distinctId: userId, goalId: change.goalId },
    brief: change.text,
    form,
    language: step.lesson.language,
    screen,
    step,
    userId,
  };
}
export async function drawTutorFigure({
  figureId,
  earlier,
}: {
  figureId: string;
  earlier?: { fields: unknown; problems: ActivityIssue[] };
}): Promise<FigureTry> {
  const figure = await readFigure(figureId);

  if (!figure) {
    return { status: "gone" };
  }

  const { analytics, brief, form, language, screen, step, userId } = figure;
  const targetId = toUsageClaimTarget(`tutor-figure:${figureId}`);
  const claim = await claimUsageFor({ kind: "assist", targetId, userId });

  if (claim.status !== "allowed") {
    return { status: "gone" };
  }

  const { data, provenance } = await drawFigure({
    analytics,
    brief,
    earlier: earlier?.fields,
    language,
    lessonTitle: step.lesson.title,
    problems: earlier?.problems,
    screen,
    template: describeFigureTemplate(form),
  });

  const checked = validateFigure({ fields: data.fields, form });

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

export async function checkTutorFigure({
  figureId,
  drawn,
}: {
  figureId: string;
  drawn: Extract<FigureTry, { status: "valid" }>;
}): Promise<FigureTry> {
  const figure = await readFigure(figureId);

  if (!figure) {
    return { status: "gone" };
  }

  const { analytics, language, screen } = figure;

  const { data } = await checkScreenFigure({
    analytics,
    figureAtStart: describeFigureAtStart(drawn.content),
    language,
    screen: [screen.title, screen.text].filter(Boolean).join("\n\n"),
  });

  return data.contradiction
    ? {
        fields: drawn.content.fields,
        problems: [{ code: "answerMismatch", message: data.contradiction, path: "fields" }],
        status: "invalid",
      }
    : drawn;
}
