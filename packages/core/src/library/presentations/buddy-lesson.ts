import "server-only";
import { type LensForm } from "@zoonk/ai/tasks/profile/lens-catalog";
import { prisma } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { isDrawnForm } from "../../lesson-questions/figures/figure-template";
import { toTutorFigureView } from "../../lesson-questions/figures/teaching-change-view";
import { loadGoalLens } from "../../profile/lens/load-goal-lens";
import { libraryRowsVisibleTo } from "../_utils/library-visibility";
import { CURRENT_STEPS } from "../lessons/lesson-versions";
import { type AppliedFigure, type Presentation } from "./contract";

export async function buddyLesson({ goalId, userId }: { goalId: string; userId: string }) {
  const lens = await loadGoalLens({ goalId, userId });

  const ids = [...lens.forms, ...lens.world].flatMap(({ basis }) =>
    basis.kind === "saying" ? [basis.sayingId] : [],
  );

  if (ids.length === 0) {
    return [];
  }

  const saying = await prisma.learnerSaying.findFirst({
    orderBy: { updatedAt: "desc" },
    select: { sourceRef: true },
    where: { goalId, id: { in: ids }, removedAt: null, source: "buddy", userId },
  });

  const id = uuidSchema().safeParse(saying?.sourceRef).data;

  if (!id) {
    return [];
  }

  const question = await prisma.lessonQuestion.findFirst({
    select: { thread: { select: { libraryLessonId: true } } },
    where: { id, thread: { userId } },
  });

  const lessonId = question?.thread.libraryLessonId;
  return lessonId ? [lessonId] : [];
}

export async function appliedFigures({
  goalId,
  lessonId,
  userId,
}: {
  goalId: string;
  lessonId: string;
  userId: string;
}) {
  const changes = await prisma.teachingChange.findMany({
    orderBy: { decidedAt: "desc" },
    select: { id: true, question: { select: { figure: true } } },
    where: {
      goalId,
      question: {
        figure: {
          brief: null,
          status: "ready",
          step: {
            ...CURRENT_STEPS,
            lesson: { ...libraryRowsVisibleTo(userId), contentStatus: "completed" },
            lessonId,
          },
          userId,
        },
      },
      saying: { removedAt: null, userId },
      status: "applied",
      userId,
    },
  });

  return changes.flatMap(({ id, question }) => {
    const stepId = question.figure?.stepId;
    const figure = toTutorFigureView(question.figure);

    return stepId && figure?.content && isDrawnForm(figure.form)
      ? [{ changeId: id, explore: figure.content, form: figure.form, stepId }]
      : [];
  });
}

export function withApplied(presentation: Presentation | undefined, applied: AppliedFigure[]) {
  if (!applied[0]) {
    return presentation ?? null;
  }

  const view: Presentation = presentation ?? {
    available: [],
    lead: null,
    original: null,
    ready: [],
    stepId: applied[0].stepId,
    worldLine: null,
  };

  const overrides = new Set<LensForm>(
    applied.filter((figure) => figure.stepId === view.stepId).map((figure) => figure.form),
  );

  const ready = view.ready.filter((item) => !overrides.has(item.form));
  const lead = view.lead && overrides.has(view.lead) ? view.original : view.lead;
  return { ...view, applied, lead, ready };
}
