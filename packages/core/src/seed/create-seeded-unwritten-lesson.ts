import "server-only";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { scopeIdentityKey } from "@zoonk/utils/identity-key";
import { loadGoalNext } from "../stops/_utils/goal-agenda";

async function findNextLesson({ goalId, now }: { goalId: string; now: Date }) {
  const goal = foundRow(await db.query.goals.findFirst({ where: { id: goalId } }));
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
 * The learner's next planned lesson as a private copy with nothing written yet, in its place in the
 * plan and the day, so starting it starts a real writing run. It copies a written lesson, whose
 * screens `finishSeededLessonWriting` gives it: when the next one is only an outline, the plan's
 * first written one trades places with it.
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

  return db.transaction(async (tx) => {
    const planned = await tx.query.planItems.findMany({
      orderBy: { position: "asc" },
      where: { kind: "lesson", lessonId: { isNotNull: true }, plan: { goalId }, status: "todo" },
      with: { lesson: { with: { skills: true } } },
    });

    const item = planned.find((candidate) => candidate.lessonId === lessonId);

    const written = [item, ...planned].find(
      (candidate) => candidate?.lesson?.contentStatus === "completed",
    );

    if (!item || !written?.lesson) {
      throw new Error("--state lesson-writing needs a written lesson still to do. Try Pedro.");
    }

    const { lesson } = written;

    await tx
      .insert(tables.lessons)
      .values({
        canDo: lesson.canDo,
        coverLine: lesson.coverLine,
        description: lesson.description,
        estimatedMinutes: lesson.estimatedMinutes,
        iconId: lesson.iconId,
        id,
        identityKey: scopeIdentityKey({ key: `persona-unwritten:${id}`, ownerId: userId }),
        language: lesson.language,
        level: lesson.level,
        model: lesson.model,
        normalizedTitle: lesson.normalizedTitle,
        ownerId: userId,
        promptVersion: lesson.promptVersion,
        runId: lesson.runId,
        setTitle: lesson.setTitle,
        slug: lesson.slug,
        targetLanguage: lesson.targetLanguage,
        title: lesson.title,
        visibility: "private",
      });

    if (lesson.skills.length > 0) {
      await tx
        .insert(tables.lessonSkills)
        .values(lesson.skills.map(({ skillId }) => ({ lessonId: id, skillId })));
    }

    if (written.id !== item.id) {
      await tx
        .update(tables.planItems)
        .set({ lessonId, skillId: item.skillId, titleSnapshot: item.titleSnapshot })
        .where(eq(tables.planItems.id, written.id))
        .returning({ id: tables.planItems.id })
        .then(foundRow);
    }

    await tx
      .update(tables.planItems)
      .set({ lessonId: id, skillId: written.skillId, titleSnapshot: written.titleSnapshot })
      .where(eq(tables.planItems.id, item.id))
      .returning({ id: tables.planItems.id })
      .then(foundRow);

    const earlier = await tx.$count(
      tables.planItems,
      matching.planItems({ plan: { goalId }, position: { lt: item.position } }),
    );

    if (earlier === 0) {
      await tx
        .update(tables.goals)
        .set({ openingLessonId: id })
        .where(eq(tables.goals.id, goalId))
        .returning({ id: tables.goals.id })
        .then(foundRow);
    }

    return id;
  });
}
