import "server-only";
import { and, countRows, found, prisma } from "@zoonk/db";
import { scopeIdentityKey } from "@zoonk/utils/identity-key";
import { loadGoalNext } from "../stops/_utils/goal-agenda";

async function findNextLesson({ goalId, now }: { goalId: string; now: Date }) {
  const goal = await prisma.orm.public.Goal.where({ id: goalId }).firstOrThrow();
  const next = await loadGoalNext({ goal, now });

  if (next?.status !== "study") {
    throw new Error("--state lesson-writing needs a lesson to study. Try Pedro.");
  }

  const stop = next.block.stops.find(({ key }) => key === next.nextKey);

  if (!stop || stop.kind !== "lesson" || stop.status !== "todo" || !stop.lessonId) {
    throw new Error("--state lesson-writing needs a lesson as the next stop. Try Pedro.");
  }

  return stop.lessonId;
}

/**
 * A private copy of the learner's next planned lesson with nothing written yet, in its place in the
 * plan and the day, so starting it starts a real writing run.
 */
export async function createSeededUnwrittenLesson({
  goalId,
  pathNow,
  userId,
}: {
  goalId: string;
  pathNow: Date;
  userId: string;
}) {
  const id = crypto.randomUUID();
  const lessonId = await findNextLesson({ goalId, now: pathNow });

  return prisma.transaction(async (tx) => {
    const item = await tx.orm.public.PlanItem.where((row) =>
      and(
        row.kind.eq("lesson"),
        row.lessonId.eq(lessonId),
        row.plan.some((plan) => plan.goalId.eq(goalId)),
        row.status.eq("todo"),
      ),
    )
      .orderBy((row) => row.position.asc())
      .include("lesson", (lessonRow) => lessonRow.include("skills"))
      .first();

    if (!item?.lesson) {
      throw new Error("--state lesson-writing needs a planned lesson. Try Pedro.");
    }

    const { lesson } = item;

    await tx.orm.public.Lesson.create({
      canDo: lesson.canDo,
      description: lesson.description,
      estimatedMinutes: lesson.estimatedMinutes,
      id,
      identityKey: scopeIdentityKey({ key: `persona-unwritten:${id}`, ownerId: userId }),
      language: lesson.language,
      level: lesson.level,
      model: lesson.model,
      normalizedTitle: lesson.normalizedTitle,
      ownerId: userId,
      promptVersion: lesson.promptVersion,
      runId: lesson.runId,
      slug: lesson.slug,
      targetLanguage: lesson.targetLanguage,
      title: lesson.title,
      visibility: "private",
    });

    await tx.orm.public.LessonSkill.createAndCount(
      lesson.skills.map(({ skillId }) => ({ lessonId: id, skillId })),
    );

    await found(tx.orm.public.PlanItem.where({ id: item.id }).updateAll({ lessonId: id }));

    const earlier = await countRows(
      tx.orm.public.PlanItem.where((row) =>
        and(
          row.plan.some((plan) => plan.goalId.eq(goalId)),
          row.position.lt(item.position),
        ),
      ),
    );

    if (earlier === 0) {
      await found(tx.orm.public.Goal.where({ id: goalId }).updateAll({ openingLessonId: id }));
    }

    return id;
  });
}
