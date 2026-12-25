import "server-only";
import { checkScreenFigure } from "@zoonk/ai/tasks/tutor/check-screen-figure";
import { drawFigure } from "@zoonk/ai/tasks/tutor/draw-figure";
import { type Filter, db, matching, tables } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { type ActivityIssue } from "../../library/activities/define-activity-template";
import { withoutDrawingRequests } from "../_utils/drawing-requests";
import { type FigureContent } from "../teaching-change-contract";
import { chartMismatch, describeFigureForCheck } from "./figure-at-start";
import { describeFigureTemplate, isDrawnForm, validateFigure } from "./figure-template";

const MAX_PROBLEMS = 12;

type FigureProvenance = {
  generatedAt: string;
  model: string;
  promptVersion: string;
  runId: string;
};

export type FigureTry =
  | { status: "gone" | "unsuitable" }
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

  return { text: JSON.stringify(withoutDrawingRequests(content)), title: null };
}

const stepSelect = {
  columns: { content: true, id: true },
  with: { lesson: { columns: { language: true, title: true, visibility: true } } },
} as const;

async function readFigure(figureId: string, userId: string) {
  const figure = await db.query.tutorFigures.findFirst({
    columns: { form: true, status: true },
    where: { id: figureId },
    with: { step: { ...stepSelect } },
  });

  if (!figure?.step || figure.status !== "drawing" || !isDrawnForm(figure.form)) {
    return null;
  }

  const { step, form } = figure;
  const screen = readScreen(step.content);

  if (!screen) {
    return null;
  }

  return {
    analytics: {
      contentScope:
        step.lesson.visibility === "private" ? ("personal" as const) : ("shared" as const),
      distinctId: userId,
    },
    form,
    language: step.lesson.language,
    screen,
    step,
  };
}
export async function drawTutorFigure({
  figureId,
  userId,
  earlier,
}: {
  figureId: string;
  userId: string;
  earlier?: { fields: unknown; problems: ActivityIssue[] };
}): Promise<FigureTry> {
  const figure = await readFigure(figureId, userId);

  if (!figure) {
    return { status: "gone" };
  }

  const { analytics, form, language, screen, step } = figure;

  const { data, provenance } = await drawFigure({
    analytics,
    brief: form,
    earlier: earlier?.fields,
    language,
    lessonTitle: step.lesson.title,
    problems: earlier?.problems,
    screen,
    template: describeFigureTemplate(form),
  });

  if (data.fields === null && (form === "chart" || form === "timeline")) {
    return { status: "unsuitable" };
  }

  const checked = validateFigure({ fields: data.fields, form, language });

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
  const where = { id: figureId, status: "drawing" } satisfies Filter<"tutorFigures">;

  if (result.status !== "valid") {
    await db
      .update(tables.tutorFigures)
      .set({ status: "failed" })
      .where(matching.tutorFigures(where));

    return;
  }

  const { content, provenance } = result;

  await db
    .update(tables.tutorFigures)
    .set({ ...provenance, content, generatedAt: new Date(provenance.generatedAt), status: "ready" })
    .where(matching.tutorFigures(where));
}

export async function checkTutorFigure({
  figureId,
  userId,
  drawn,
}: {
  figureId: string;
  userId: string;
  drawn: Extract<FigureTry, { status: "valid" }>;
}): Promise<FigureTry> {
  const figure = await readFigure(figureId, userId);

  if (!figure) {
    return { status: "gone" };
  }

  const { analytics, language, screen } = figure;

  const { data } = await checkScreenFigure({
    analytics,
    ...describeFigureForCheck(drawn.content, language),
    form: figure.form,
    language,
    screen: [screen.title, screen.text].filter(Boolean).join("\n\n"),
  });

  const problem =
    data.contradiction || chartMismatch({ content: drawn.content, pairs: data.pairs ?? [] });

  return problem
    ? {
        fields: drawn.content.fields,
        problems: [{ code: "answerMismatch", message: problem, path: "fields" }],
        status: "invalid",
      }
    : drawn;
}
