import "server-only";
import { type Filter, type TransactionClient, and, executeSql, or, sql } from "@zoonk/db";

type Copied = {
  /** Their plans of the team's courses. */
  goalIds: readonly string[];
  /** Lessons written for them from what the team taught. */
  lessonIds: readonly string[];
  mistakeIds: readonly string[];
  organizationId: string;
  /** What they asked the buddy about any of it. */
  questions: Filter<"LessonQuestion">;
  userIds: readonly string[];
};

/** Saves keep a title, so they still name a lesson that's gone. */
async function forgetSaves(
  tx: TransactionClient,
  { lessonIds, organizationId, userIds }: Copied,
): Promise<void> {
  await executeSql(
    sql`
    DELETE FROM saved_lessons saved
    WHERE saved.user_id = ANY(${userIds}::uuid[])
      AND (saved.lesson_id = ANY(${lessonIds}::uuid[]) OR EXISTS (
        SELECT 1 FROM library_lessons lesson
        WHERE lesson.id = saved.lesson_id AND lesson.organization_id = ${organizationId}::uuid
          AND lesson.owner_id IS NULL AND lesson.visibility = 'private'
      ))
  `,
    tx,
  );

  await executeSql(
    sql`
    DELETE FROM saved_mind_maps saved
    WHERE saved.user_id = ANY(${userIds}::uuid[])
      AND (saved.target_id = ANY(${lessonIds}::uuid[]) OR EXISTS (
        SELECT 1 FROM library_lessons lesson
        WHERE lesson.id = saved.target_id AND lesson.organization_id = ${organizationId}::uuid
          AND lesson.owner_id IS NULL AND lesson.visibility = 'private'
      ) OR EXISTS (
        SELECT 1 FROM library_chapters chapter
        WHERE chapter.id = saved.target_id AND chapter.organization_id = ${organizationId}::uuid
          AND chapter.owner_id IS NULL AND chapter.visibility = 'private'
      ))
  `,
    tx,
  );
}

/** The buddy keeps a line about what it heard, with where it heard it. */
async function forgetHeard(
  tx: TransactionClient,
  { goalIds, questions, userIds }: Copied,
): Promise<void> {
  const asked = await tx.orm.public.LessonQuestion.where(questions).select("id").all();
  const questionIds = asked.map((question) => question.id);

  await tx.orm.public.LearnerSaying.where((row) =>
    and(row.source.eq("buddy"), row.sourceRef.in(questionIds), row.userId.in(userIds)),
  ).deleteAndCount();

  await executeSql(
    sql`
    DELETE FROM memory_facts
    WHERE user_id = ANY(${userIds}::uuid[])
      AND source_ref->>'id' = ANY(${[...goalIds, ...questionIds]}::text[])
  `,
    tx,
  );
}

/**
 * What someone did stays, with its time and score, and loses the words. Practice and reviews name no
 * lesson, so the plan they were done in finds them.
 */
async function blankHistory(
  tx: TransactionClient,
  { goalIds, lessonIds, mistakeIds, organizationId, userIds }: Copied,
): Promise<void> {
  await tx.orm.public.StudySessionBlock.where((row) =>
    and(
      or(
        row.lesson.some((lesson) =>
          and(
            lesson.organizationId.eq(organizationId),
            lesson.ownerId.isNull(),
            lesson.visibility.eq("private"),
          ),
        ),
        row.lessonId.in([...lessonIds]),
        row.session.some((session) => session.goalId.in([...goalIds])),
      ),
      row.session.some((session) => session.userId.in([...userIds])),
    ),
  ).updateAndCount({ canDo: null, payload: {} });

  // A day's missions name the chapter to finish. They end with the plan, so nothing reads them.
  await tx.orm.public.StudySession.where((row) =>
    and(row.goalId.in([...goalIds]), row.userId.in([...userIds])),
  ).updateAndCount({ missions: {} });

  await executeSql(
    sql`
    UPDATE learning_events event
    SET title_snapshot = NULL
    WHERE event.user_id = ANY(${userIds}::uuid[]) AND event.title_snapshot IS NOT NULL
      AND (
        event.goal_id = ANY(${goalIds}::uuid[])
        OR event.content_ids->>'lessonId' = ANY(${lessonIds}::text[])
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
  `,
    tx,
  );

  await executeSql(
    sql`
    UPDATE model_grades grade
    SET result = NULL
    WHERE grade.user_id = ANY(${userIds}::uuid[]) AND grade.result IS NOT NULL
      AND (
        EXISTS (
          SELECT 1 FROM items item JOIN skills skill ON skill.id = item.skill_id
          WHERE item.id = grade.question_id
            AND (skill.id = ANY(${mistakeIds}::uuid[])
              OR (item.organization_id = ${organizationId}::uuid AND item.team_only)
              OR (skill.organization_id = ${organizationId}::uuid AND skill.owner_id IS NULL
                AND skill.visibility = 'private'))
        )
        OR EXISTS (
          SELECT 1 FROM library_steps step JOIN library_lessons lesson ON lesson.id = step.lesson_id
          WHERE step.id = grade.question_id
            AND (lesson.id = ANY(${lessonIds}::uuid[]) OR (
              lesson.organization_id = ${organizationId}::uuid AND lesson.owner_id IS NULL
              AND lesson.visibility = 'private'
            ))
        )
      )
  `,
    tx,
  );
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

  await executeSql(
    sql`
    DELETE FROM plan_change_snapshots snapshot
    USING plan_changes change, plans plan, goals goal
    WHERE change.id = snapshot.change_id AND plan.id = change.plan_id AND goal.id = plan.goal_id
      AND goal.user_id = ANY(${userIds}::uuid[])
      AND EXISTS (
        SELECT 1 FROM unnest(${lessonIds}::text[]) AS lesson(id)
        WHERE strpos(snapshot.plan::text, lesson.id) > 0
      )
  `,
    tx,
  );

  await executeSql(
    sql`
    DELETE FROM plan_changes change
    USING plans plan, goals goal
    WHERE plan.id = change.plan_id AND goal.id = plan.goal_id
      AND goal.user_id = ANY(${userIds}::uuid[])
      AND EXISTS (
        SELECT 1 FROM unnest(${lessonIds}::text[]) AS lesson(id)
        WHERE strpos(change.payload::text, lesson.id) > 0
      )
  `,
    tx,
  );

  await tx.orm.public.PlanItem.where((row) =>
    and(
      row.lessonId.in([...lessonIds]),
      row.plan.some((plan) => plan.goal.some((goal) => goal.userId.in([...userIds]))),
    ),
  ).deleteAndCount();
}

/**
 * Takes the team's words out of every copy a person who left it keeps, before the lessons and
 * questions they point at are gone. A new table that copies a title, a question or a sentence for
 * one person is cleared here; `findWordsKept` looks through all of them.
 */
export async function forgetCopiedWords(tx: TransactionClient, copied: Copied): Promise<void> {
  const { mistakeIds, organizationId, userIds } = copied;

  await forgetSaves(tx, copied);
  await forgetHeard(tx, copied);
  await blankHistory(tx, copied);

  await tx.orm.public.StepExampleLine.where((row) =>
    and(
      row.step.some((step) =>
        step.lesson.some((lesson) =>
          and(
            lesson.organizationId.eq(organizationId),
            lesson.ownerId.isNull(),
            lesson.visibility.eq("private"),
          ),
        ),
      ),
      row.userId.in(userIds),
    ),
  ).deleteAndCount();

  await executeSql(
    sql`
    DELETE FROM mistake_practice_rounds
    WHERE user_id = ANY(${userIds}::uuid[]) AND mistake_ids && ${mistakeIds}::uuid[]
  `,
    tx,
  );

  await forgetInOwnPlans(tx, copied);
}
