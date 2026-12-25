import "server-only";
import { type Filter, type TransactionClient, matching, sql, tables } from "@zoonk/db";

type Copied = {
  /** Their plans of the team's courses. */
  goalIds: readonly string[];
  /** Lessons written for them from what the team taught. */
  lessonIds: readonly string[];
  mistakeIds: readonly string[];
  organizationId: string;
  /** What they asked the buddy about any of it. */
  questions: Filter<"lessonQuestions">;
  userIds: readonly string[];
};

/** Saves keep a title, so they still name a lesson that's gone. */
async function forgetSaves(
  tx: TransactionClient,
  { lessonIds, organizationId, userIds }: Copied,
): Promise<void> {
  await tx.execute(sql`
    DELETE FROM saved_lessons saved
    WHERE saved.user_id = ANY(${sql.param(userIds)}::uuid[])
      AND (saved.lesson_id = ANY(${sql.param(lessonIds)}::uuid[]) OR EXISTS (
        SELECT 1 FROM library_lessons lesson
        WHERE lesson.id = saved.lesson_id AND lesson.organization_id = ${organizationId}::uuid
          AND lesson.owner_id IS NULL AND lesson.visibility = 'private'
      ))
  `);

  await tx.execute(sql`
    DELETE FROM saved_mind_maps saved
    WHERE saved.user_id = ANY(${sql.param(userIds)}::uuid[])
      AND (saved.target_id = ANY(${sql.param(lessonIds)}::uuid[]) OR EXISTS (
        SELECT 1 FROM library_lessons lesson
        WHERE lesson.id = saved.target_id AND lesson.organization_id = ${organizationId}::uuid
          AND lesson.owner_id IS NULL AND lesson.visibility = 'private'
      ) OR EXISTS (
        SELECT 1 FROM library_chapters chapter
        WHERE chapter.id = saved.target_id AND chapter.organization_id = ${organizationId}::uuid
          AND chapter.owner_id IS NULL AND chapter.visibility = 'private'
      ))
  `);
}

/** The buddy keeps a line about what it heard, with where it heard it. */
async function forgetHeard(
  tx: TransactionClient,
  { goalIds, questions, userIds }: Copied,
): Promise<void> {
  const userId = { in: [...userIds] };

  const asked = await tx.query.lessonQuestions.findMany({
    columns: { id: true },
    where: questions,
  });

  const questionIds = asked.map((question) => question.id);

  await tx
    .delete(tables.learnerSayings)
    .where(
      matching.learnerSayings({ source: "buddy", sourceRef: { in: [...questionIds] }, userId }),
    );

  await tx.execute(sql`
    DELETE FROM memory_facts
    WHERE user_id = ANY(${sql.param(userIds)}::uuid[])
      AND source_ref->>'id' = ANY(${sql.param([...goalIds, ...questionIds])}::text[])
  `);
}

/**
 * What someone did stays, with its time and score, and loses the words. Practice and reviews name no
 * lesson, so the plan they were done in finds them.
 */
async function blankHistory(
  tx: TransactionClient,
  { goalIds, lessonIds, mistakeIds, organizationId, userIds }: Copied,
): Promise<void> {
  await tx
    .update(tables.studySessionBlocks)
    .set({ canDo: null, payload: {} })
    .where(
      matching.studySessionBlocks({
        OR: [
          { lesson: { organizationId, ownerId: { isNull: true }, visibility: "private" } },
          { lessonId: { in: [...lessonIds] } },
          { session: { goalId: { in: [...goalIds] } } },
        ],
        session: { userId: { in: [...userIds] } },
      }),
    );

  // A day's missions name the chapter to finish. They end with the plan, so nothing reads them.
  await tx
    .update(tables.studySessions)
    .set({ missions: {} })
    .where(matching.studySessions({ goalId: { in: [...goalIds] }, userId: { in: [...userIds] } }));

  await tx.execute(sql`
    UPDATE learning_events event
    SET title_snapshot = NULL
    WHERE event.user_id = ANY(${sql.param(userIds)}::uuid[]) AND event.title_snapshot IS NOT NULL
      AND (
        event.goal_id = ANY(${sql.param(goalIds)}::uuid[])
        OR event.content_ids->>'lessonId' = ANY(${sql.param(lessonIds)}::text[])
        OR EXISTS (
          SELECT 1 FROM library_lessons lesson
          WHERE lesson.id::text = event.content_ids->>'lessonId'
            AND lesson.organization_id = ${organizationId}::uuid AND lesson.owner_id IS NULL
            AND lesson.visibility = 'private'
        )
        OR EXISTS (
          SELECT 1 FROM library_chapters chapter
          WHERE chapter.id::text = event.content_ids->>'chapterId'
            AND chapter.organization_id = ${organizationId}::uuid AND chapter.owner_id IS NULL
            AND chapter.visibility = 'private'
        )
      )
  `);

  await tx.execute(sql`
    UPDATE model_grades grade
    SET result = NULL
    WHERE grade.user_id = ANY(${sql.param(userIds)}::uuid[]) AND grade.result IS NOT NULL
      AND (
        EXISTS (
          SELECT 1 FROM items item JOIN skills skill ON skill.id = item.skill_id
          WHERE item.id = grade.question_id
            AND (skill.id = ANY(${sql.param(mistakeIds)}::uuid[])
              OR (item.organization_id = ${organizationId}::uuid AND item.team_only)
              OR (skill.organization_id = ${organizationId}::uuid AND skill.owner_id IS NULL
                AND skill.visibility = 'private'))
        )
        OR EXISTS (
          SELECT 1 FROM library_steps step JOIN library_lessons lesson ON lesson.id = step.lesson_id
          WHERE step.id = grade.question_id
            AND (lesson.id = ANY(${sql.param(lessonIds)}::uuid[]) OR (
              lesson.organization_id = ${organizationId}::uuid AND lesson.owner_id IS NULL
              AND lesson.visibility = 'private'
            ))
        )
      )
  `);
}

/**
 * Going deeper in a plan of their own can take a lesson written from the team's. The change that
 * placed it, and what the plan was before one, name it too.
 */
async function forgetInOwnPlans(
  tx: TransactionClient,
  { lessonIds, userIds }: Copied,
): Promise<void> {
  if (lessonIds.length === 0) {
    return;
  }

  await tx.execute(sql`
    DELETE FROM plan_change_snapshots snapshot
    USING plan_changes change, plans plan, goals goal
    WHERE change.id = snapshot.change_id AND plan.id = change.plan_id AND goal.id = plan.goal_id
      AND goal.user_id = ANY(${sql.param(userIds)}::uuid[])
      AND EXISTS (
        SELECT 1 FROM unnest(${sql.param(lessonIds)}::text[]) AS lesson(id)
        WHERE strpos(snapshot.plan::text, lesson.id) > 0
      )
  `);

  await tx.execute(sql`
    DELETE FROM plan_changes change
    USING plans plan, goals goal
    WHERE plan.id = change.plan_id AND goal.id = plan.goal_id
      AND goal.user_id = ANY(${sql.param(userIds)}::uuid[])
      AND EXISTS (
        SELECT 1 FROM unnest(${sql.param(lessonIds)}::text[]) AS lesson(id)
        WHERE strpos(change.payload::text, lesson.id) > 0
      )
  `);

  await tx
    .delete(tables.planItems)
    .where(
      matching.planItems({
        lessonId: { in: [...lessonIds] },
        plan: { goal: { userId: { in: [...userIds] } } },
      }),
    );
}

/**
 * Takes the team's words out of every copy a person who left it keeps, before the lessons and
 * questions they point at are gone. A new table that copies a title, a question or a sentence for
 * one person is cleared here; `findWordsKept` looks through all of them.
 */
export async function forgetCopiedWords(tx: TransactionClient, copied: Copied): Promise<void> {
  const { mistakeIds, organizationId, userIds } = copied;
  const userId = { in: [...userIds] };

  await forgetSaves(tx, copied);
  await forgetHeard(tx, copied);
  await blankHistory(tx, copied);

  await tx
    .delete(tables.stepExampleLines)
    .where(
      matching.stepExampleLines({
        step: { lesson: { organizationId, ownerId: { isNull: true }, visibility: "private" } },
        userId,
      }),
    );

  if (mistakeIds.length > 0) {
    await tx
      .delete(tables.mistakePracticeRounds)
      .where(
        matching.mistakePracticeRounds({ mistakeIds: { arrayOverlaps: [...mistakeIds] }, userId }),
      );
  }

  await forgetInOwnPlans(tx, copied);
}
