import "server-only";
import { type LessonForms } from "@zoonk/ai/tasks/lesson-spec/lesson-spec-rules";
import { type LensForm } from "@zoonk/ai/tasks/profile/lens-catalog";
import { prisma } from "@zoonk/db";
import { cacheTag } from "next/cache";
import { z } from "zod";
import { getAllowanceCacheTag, getLearningProfileCacheTag } from "../../cache/tags";
import { isDrawnForm } from "../../lesson-questions/figures/figure-template";
import { sharedFigureTarget } from "../../lesson-questions/figures/tutor-figures";
import { recordFormPick } from "../../profile/lens/form-evidence";
import { type GoalLensView } from "../../profile/lens/lens-contract";
import { loadGoalLens } from "../../profile/lens/load-goal-lens";
import { getSession } from "../../users/get-session";
import { libraryRowsVisibleTo } from "../_utils/library-visibility";
import { parseStoredLessonSpec } from "../lessons/_utils/stored-lesson-spec";
import { CURRENT_STEPS } from "../lessons/lesson-versions";
import { explanationContentSchema } from "../steps/contract/teaching-steps";
import { appliedFigures, buddyLesson, withApplied } from "./buddy-lesson";
import { type Presentation, type PresentationRequest, formContentSchema } from "./contract";
import { getWorld } from "./public-world";

const worldLineSchema = z.object({ line: z.string().min(1) });
type Scope = { goalId: string; lessonId: string };
export type PresentationTarget = Scope & {
  userId: string;
  stepId: string;
  key: string;
  writing?: boolean;
  figureId?: string;
};

function originalForm(content: z.infer<typeof explanationContentSchema>): LensForm | null {
  if (content.explore) {
    return "explorable";
  }

  if (content.visual?.kind === "timeline") {
    return "timeline";
  }

  if (content.visual) {
    return content.visual.kind === "chart" ? "chart" : "diagram";
  }

  return content.image ? "scene" : null;
}

async function load({
  goalId,
  lessonId,
  userId,
  writing = false,
}: Scope & { userId: string; writing?: boolean }) {
  const goal = await prisma.goal.findFirst({ select: { id: true }, where: { id: goalId, userId } });

  if (!goal) {
    return null;
  }

  const [loaded] = await readLessons({ goalId, lessonIds: [lessonId], userId, writing });
  return loaded ?? null;
}

async function readLessons({
  goalId,
  lessonIds,
  userId,
  writing,
}: {
  goalId: string;
  lessonIds: string[];
  userId: string;
  writing: boolean;
}) {
  if (lessonIds.length === 0) {
    return [];
  }

  const [lens, lessons] = await Promise.all([
    loadGoalLens({ goalId, userId }),
    prisma.lesson.findMany({
      select: {
        id: true,
        ownerId: true,
        spec: true,
        steps: {
          orderBy: { position: "asc" },
          select: {
            content: true,
            id: true,
            presentations: { select: { content: true, key: true } },
          },
          where: { ...CURRENT_STEPS, kind: "explanation" },
        },
      },
      where: {
        id: { in: lessonIds },
        ...libraryRowsVisibleTo(userId),
        targetLanguage: null,
        ...(!writing && { contentStatus: "completed" }),
      },
    }),
  ]);

  const excludeScenes = lens.forms.some(
    (entry) => entry.stance === "exclude" && entry.value === "scene",
  );

  return lessons.map((lesson) => {
    const lessonId = lesson.id;
    const step = lesson.steps[0];
    const spec = parseStoredLessonSpec(lesson.spec);
    const content = explanationContentSchema.safeParse(step?.content).data;

    if (!step || !content) {
      return null;
    }

    const preferred = lens.forms.find((entry) => entry.stance === "lead");
    const forms = spec?.forms ?? (preferred ? { alternates: [], lead: preferred.value } : null);

    const suppressedPictureStepIds = excludeScenes
      ? lesson.steps.flatMap((explanation) => {
          const data = explanationContentSchema.safeParse(explanation.content).data;
          return data?.image && data.explore?.template !== "labeledDiagram" ? [explanation.id] : [];
        })
      : [];

    if (!forms && suppressedPictureStepIds.length === 0) {
      return null;
    }

    const world = forms && spec?.situation && !lesson.ownerId ? getWorld(lens) : undefined;
    const original = originalForm(content);

    return present({
      content,
      forms,
      goalId,
      lens,
      lessonId,
      original,
      personal: Boolean(lesson.ownerId),
      step,
      suppressedPictureStepIds,
      userId,
      world,
      writing,
    });
  });
}

function present({
  content,
  forms,
  goalId,
  lens,
  lessonId,
  original,
  personal,
  step,
  suppressedPictureStepIds,
  userId,
  world,
  writing,
}: Scope & {
  content: z.infer<typeof explanationContentSchema>;
  forms: LessonForms | null;
  suppressedPictureStepIds: string[];
  lens: GoalLensView;
  original: LensForm | null;
  personal: boolean;
  step: { id: string; presentations: { key: string; content: unknown }[] };
  userId: string;
  world: string | undefined;
  writing: boolean;
}) {
  const { planned, leads, excluded } = planForms({ forms, lens });

  const target = (key: string): PresentationTarget => ({
    goalId,
    key,
    lessonId,
    stepId: step.id,
    userId,
    writing,
  });

  const row = (key: string) => step.presentations.find((entry) => entry.key === key);
  const available = planned.filter((form) => form !== original && !row(form)?.content);

  const ready = planned.flatMap((form) => {
    if (form === original) {
      return [];
    }

    const saved = formContentSchema.safeParse(row(form)?.content).data;
    return saved?.form === form ? [saved] : [];
  });

  const worldKey = world ? `world:${world}` : null;

  const worldLine = worldKey
    ? (worldLineSchema.safeParse(row(worldKey)?.content).data?.line ?? null)
    : null;

  const visibleOriginal = original && !excluded.has(original) ? original : null;

  const lead =
    planned.find((form) => form === visibleOriginal || ready.some((item) => item.form === form)) ??
    visibleOriginal;

  const view: Presentation = {
    available,
    lead,
    original: visibleOriginal,
    ready,
    stepId: step.id,
    ...(suppressedPictureStepIds.length > 0 && { suppressedPictureStepIds }),
    worldLine,
  };

  const prepare = available
    .filter((form) => leads.includes(form) || form === forms?.lead)
    .map((form) => target(form));

  if (worldKey && !row(worldKey)?.content) {
    prepare.push(target(worldKey));
  }

  return { forms, personal, prepare, target, text: content.text, view, world };
}

export async function getLessonPresentation(scope: Scope) {
  "use cache: private";

  const session = await getSession();

  if (!session || session.user.isAnonymous) {
    return null;
  }

  const userId = session.user.id;
  cacheTag(getLearningProfileCacheTag(userId), getAllowanceCacheTag(userId));
  const input = { ...scope, userId };
  const [loaded, applied] = await Promise.all([load(input), appliedFigures(input)]);

  return withApplied(loaded?.view, applied);
}

export async function requestLessonPresentation({
  request,
  ...scope
}: Scope & { request: PresentationRequest }) {
  const session = await getSession();

  if (!session || session.user.isAnonymous) {
    return null;
  }

  const userId = session.user.id;
  const loaded = await load({ ...scope, userId });
  const { form, stepId, action } = request;

  if (!loaded || loaded.view.stepId !== stepId) {
    return null;
  }

  const { view } = loaded;

  if (action === "prepare" && view.available.includes(form)) {
    return { target: loaded.target(form), view };
  }

  if (view.original !== form && !view.ready.some((item) => item.form === form)) {
    return null;
  }

  if (action === "picked") {
    await recordFormPick({ ...scope, form, userId });
  }

  return { target: null, view };
}

export async function listPresentationTargets({
  goalId,
  lessonIds,
  writing = false,
}: {
  goalId: string;
  lessonIds?: string[];
  writing?: boolean;
}) {
  const goal = await prisma.goal.findUnique({ select: { userId: true }, where: { id: goalId } });

  if (!goal) {
    return [];
  }

  const ids = lessonIds ?? (await buddyLesson({ goalId, userId: goal.userId }));

  const lessons = await readLessons({ goalId, lessonIds: ids, userId: goal.userId, writing });
  return lessons.flatMap((lesson) => lesson?.prepare ?? []);
}

export async function readPresentationSource(target: PresentationTarget) {
  const { goalId, stepId, userId } = target;

  if (target.figureId) {
    const figure = await sharedFigureTarget(target.figureId);

    return figure &&
      figure.stepId === target.stepId &&
      figure.key === target.key &&
      figure.userId === target.userId &&
      figure.goalId === target.goalId
      ? { screen: { form: figure.key, goalId, stepId, userId } }
      : null;
  }

  const loaded = await load({ ...target, writing: true });

  if (!loaded || loaded.view.stepId !== target.stepId) {
    return null;
  }

  const { forms, personal, text, view, world } = loaded;

  if (world && target.key === `world:${world}`) {
    return { personal, text, world };
  }

  const form = view.available.find((name) => name === target.key);

  if (!form) {
    return null;
  }

  const included = target.writing && form === forms?.lead;

  if (isDrawnForm(form)) {
    return { included, screen: { form, goalId, stepId, userId } };
  }

  const brief =
    forms?.alternates.find((item) => item.form === form)?.brief ??
    "Show this case with the given values.";

  return { brief, form, included, personal, text };
}

function planForms({ forms, lens }: { forms: LessonForms | null; lens: GoalLensView }) {
  const excluded = new Set(
    lens.forms.filter((entry) => entry.stance === "exclude").map((entry) => entry.value),
  );

  const leads = lens.forms
    .filter((entry) => entry.stance === "lead" && !excluded.has(entry.value))
    .map((entry) => entry.value);

  const offered = forms ? [forms.lead, ...forms.alternates.map((item) => item.form)] : [];
  const planned = [...new Set([...leads, ...offered])].filter((form) => !excluded.has(form));

  return { excluded, leads, planned };
}
