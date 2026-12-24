import "server-only";
import { found, prisma, toJson } from "@zoonk/db";
import { createLibraryLesson } from "../library/lessons/create-library-lesson";
import { getDeepeningLessonIdentityKey } from "../library/lessons/deepening-lesson-identity";
import { findDeepenLessons, loadDeepenAnchor } from "./_utils/deepen-library";
import { markPlanWrite } from "./_utils/mark-plan-write";
import { parsePlanChangePayload } from "./_utils/plan-change-payload";
import { type PlanContext } from "./_utils/plan-context";
import { writePlanMetadata } from "./_utils/plan-metadata-write";
import { loadPlanAtToken } from "./_utils/plan-token";
import { revalidatePlanTags } from "./_utils/replan";
import { type PlanDeepening } from "./path/deepening-settings";
import { DEFAULT_LESSON_MINUTES } from "./path/plan-units";

async function findOrCreateLesson({
  context,
  entry,
}: {
  context: PlanContext;
  entry: PlanDeepening;
}) {
  const userId = context.goal.userId;
  const anchor = await loadDeepenAnchor({ lessonId: entry.anchorLessonId, userId });
  const skill = context.state.graph.skills.find((node) => node.skillId === entry.skillId);

  if (!anchor || !skill) {
    return null;
  }

  const [ready] = await findDeepenLessons({
    anchor,
    excluded: context.items.flatMap((item) => item.lessonId ?? []),
    objective: entry.objective,
    organizationId: context.goal.organizationId,
    skillId: skill.skillId,
    skillName: skill.name,
    userId,
  });

  if (ready) {
    return ready;
  }

  const { lesson } = await createLibraryLesson({
    description: entry.objective,
    estimatedMinutes: DEFAULT_LESSON_MINUTES,
    homeChapterId: null,
    identityKey: getDeepeningLessonIdentityKey({
      anchorId: anchor.id,
      ownerId: userId,
      requestId: entry.id,
    }),
    language: anchor.language,
    level: anchor.level,
    ownerId: userId,
    provenance: {
      generatedAt: new Date(),
      model: "pending",
      promptVersion: "pending",
      runId: "pending",
    },
    skillIds: [skill.skillId],
    targetLanguage: anchor.targetLanguage,
    title: entry.objective,
  });

  return lesson;
}

async function placeLesson({
  context,
  entry,
  lesson,
}: {
  context: PlanContext;
  entry: PlanDeepening;
  lesson: { id: string; title: string };
}) {
  return writePlanMetadata({
    context,
    write: async (tx) => {
      const slot = await tx.orm.public.PlanItem.where({
        kind: "lesson",
        lessonId: null,
        planId: context.plan.id,
        skillId: entry.skillId,
        status: "todo",
      })
        .select("id")
        .first();

      if (!slot) {
        return null;
      }

      await markPlanWrite(tx, context.plan);

      await found(
        tx.orm.public.PlanItem.where({ id: slot.id }).updateAll({
          lessonId: lesson.id,
          titleSnapshot: lesson.title,
        }),
      );

      const deepenings = context.state.settings.deepenings?.map((stored) =>
        stored.id === entry.id ? { ...stored, lessonIds: [lesson.id], write: false } : stored,
      );

      await found(
        tx.orm.public.Plan.where({ id: context.plan.id }).updateAll({
          settings: toJson({ ...context.state.settings, deepenings }),
        }),
      );

      return lesson.id;
    },
  });
}

/** Resolves an applied request's reserved lesson for the existing lesson-writing workflow. */
export async function prepareDeepeningLesson({
  changeId,
  goalId,
  userId,
}: {
  changeId: string;
  goalId: string;
  userId: string;
}): Promise<string | null> {
  const context = await loadPlanAtToken(goalId);

  if (!context || context.goal.userId !== userId) {
    return null;
  }

  const entry = context.state.settings.deepenings?.find(({ id }) => id === changeId);

  const change =
    entry &&
    (await prisma.orm.public.PlanChange.where({
      id: changeId,
      planId: context.plan.id,
      status: "applied",
    })
      .select("payload")
      .first());

  if (
    !entry ||
    !change ||
    !parsePlanChangePayload(change.payload).operations.some(
      (operation) =>
        operation.kind === "deepenTopic" && operation.requestId === changeId && operation.write > 0,
    )
  ) {
    return null;
  }

  if (!entry.write) {
    return entry.lessonIds[0] ?? null;
  }

  const lesson = await findOrCreateLesson({ context, entry });

  if (!lesson) {
    return null;
  }

  // Content identity writes can update the source token. Read it again before claiming this slot.
  const current = await loadPlanAtToken(goalId);
  const pending = current?.state.settings.deepenings?.find(({ id }) => id === changeId);

  if (!current || !pending?.write) {
    return pending?.lessonIds[0] ?? null;
  }

  const placed = await placeLesson({ context: current, entry: pending, lesson });

  if (placed) {
    revalidatePlanTags(userId);
  }

  return placed;
}
