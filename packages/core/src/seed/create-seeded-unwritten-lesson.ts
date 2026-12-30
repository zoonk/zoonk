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

  return db.transaction(async (tx) => {
    const item = await tx.query.planItems.findFirst({
      orderBy: { position: "asc" },
      where: { kind: "lesson", lessonId, plan: { goalId }, status: "todo" },
      with: { lesson: { with: { skills: true } } },
    });

    if (!item?.lesson) {
      throw new Error("--state lesson-writing needs a planned lesson. Try Pedro.");
    }

    const { lesson } = item;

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

    await tx
      .update(tables.planItems)
      .set({ lessonId: id })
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
