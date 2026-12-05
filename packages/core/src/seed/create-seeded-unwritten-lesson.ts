import "server-only";
import { prisma } from "@zoonk/db";
import { scopeIdentityKey } from "@zoonk/utils/identity-key";

/**
 * A private copy of the learner's next planned lesson with nothing written yet, in its place in the
 * plan and the day, so starting it starts a real writing run.
 */
export function createSeededUnwrittenLesson({
  goalId,
  userId,
}: {
  goalId: string;
  userId: string;
}) {
  const id = crypto.randomUUID();

  return prisma.$transaction(async (tx) => {
    const item = await tx.planItem.findFirst({
      include: { lesson: { include: { skills: true } } },
      orderBy: { position: "asc" },
      where: { kind: "lesson", lessonId: { not: null }, plan: { goalId }, status: "todo" },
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

    await tx.studySessionBlock.updateMany({
      data: { lessonId: id },
      where: { kind: "learn", lessonId: lesson.id, session: { goalId, userId }, status: "pending" },
    });

    return id;
  });
}
