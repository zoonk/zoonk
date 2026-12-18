import "server-only";
import { prisma } from "@zoonk/db";
import { scopeIdentityKey } from "@zoonk/utils/identity-key";
import { loadGoalNext } from "../stops/_utils/goal-agenda";

async function findNextLesson({ goalId, now }: { goalId: string; now: Date }) {
  const goal = await prisma.goal.findUniqueOrThrow({ where: { id: goalId } });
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

  return prisma.$transaction(async (tx) => {
    const item = await tx.planItem.findFirst({
      include: { lesson: { include: { skills: true } } },
      orderBy: { position: "asc" },
      where: { kind: "lesson", lessonId, plan: { goalId }, status: "todo" },
    });

    if (!item?.lesson) {
      throw new Error("--state lesson-writing needs a planned lesson. Try Pedro.");
    }

    const { lesson } = item;

    await tx.lesson.create({
      data: {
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
        skills: { create: lesson.skills.map(({ skillId }) => ({ skillId })) },
        slug: lesson.slug,
        targetLanguage: lesson.targetLanguage,
        title: lesson.title,
        visibility: "private",
      },
    });

    await tx.planItem.update({ data: { lessonId: id }, where: { id: item.id } });

    const earlier = await tx.planItem.count({
      where: { plan: { goalId }, position: { lt: item.position } },
    });

    if (earlier === 0) {
      await tx.goal.update({ data: { openingLessonId: id }, where: { id: goalId } });
    }

    return id;
  });
}
