import { Sql, prisma, queryRows, sql } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { goalFixture, planFixture, planItemFixture } from "@zoonk/testing/fixtures/goals";
import { learningEventFixture } from "@zoonk/testing/fixtures/learning-events";
import { lessonSkillFixture, libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { libraryStepFixture } from "@zoonk/testing/fixtures/library-steps";
import { memoryFactFixture } from "@zoonk/testing/fixtures/memory";
import { itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import { sourceFixture } from "@zoonk/testing/fixtures/sources";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { brandMemberFixture } from "../../../_test-utils/brand-member";
import { answerInSteps, mockAnswer } from "../../problems/_test-utils/company-requests";
import { createAnswerCourse } from "../../problems/answer-course";

export const FILE = "sources/team/playbook.pdf";
export const SECRET = "Loaner bikes over 900 euros need two initials on the green slip.";

/** A company with a private document and the course its team asked for, its lessons named. */
export async function teamCourse() {
  const { organization, owner } = await brandSiteFixture();
  const organizationId = organization.id;

  const [source, teammate] = await Promise.all([
    sourceFixture({ extractedText: SECRET, organizationId, visibility: "private" }),
    brandMemberFixture({ organizationId, role: "member" }),
    prisma.orm.public.Subscription.create({
      plan: "brand",
      referenceId: organizationId,
      status: "active",
    }),
  ]);

  const document = await prisma.orm.public.BrandDocument.create({
    audience: "team",
    organizationId,
    origin: "upload",
    state: "ready",
    title: "Workshop playbook.pdf",
    url: FILE,
  });

  await prisma.orm.public.BrandDocumentSource.create({
    documentId: document.id,
    sourceId: source.id,
  });

  const target = { id: crypto.randomUUID(), kind: "team" } as const;

  await prisma.transaction((tx) =>
    createAnswerCourse({
      asked: {
        language: "en",
        need: { summary: "Lend a bike", title: "Lend a bike" },
        organizationId,
        ownerId: null,
        products: [],
        provenance: null,
        teamId: organizationId,
      },
      target,
      tx,
    }),
  );

  mockAnswer(2);
  const answer = await answerInSteps(target);
  return { answer, organizationId, owner, teammate };
}

/**
 * Someone partway through the first lesson, with the team's words in everything a person keeps a
 * copy in: what they missed, asked, saved and practiced, and what we wrote for them from it.
 */
export async function studied({
  chapterId,
  lessonId,
  stepId,
  userId,
}: Record<"chapterId" | "lessonId" | "stepId" | "userId", string>) {
  const { id: goalId } = await prisma.orm.public.Goal.where({ userId }).firstOrThrow();

  const [session, elsewhere, taught] = await Promise.all([
    studySessionFixture({
      goalId,
      missions: {
        picks: [
          {
            anchor: { chapterId, lessonIds: [lessonId] },
            detail: { chapterTitle: SECRET },
            kind: "finishChapter",
            total: 1,
          },
        ],
        source: "path",
        version: 1,
      },
      userId,
    }),
    goalFixture({ userId }),
    prisma.orm.public.LessonSkill.where({ lessonId }).firstOrThrow(),
  ]);

  const block = { payload: { title: SECRET }, sessionId: session.id };

  const missed = await prisma.orm.public.Mistake.create({
    snapshot: { question: SECRET },
    stepId,
    userId,
  });

  // They asked for a lesson about it, and missed a question there too.
  const own = { ownerId: userId, visibility: "private" } as const;

  const [skill, lesson, deeper, plan] = await Promise.all([
    skillFixture({ ...own, id: missed.id }),
    libraryLessonFixture({ ...own, title: SECRET }),
    libraryLessonFixture({ ...own, title: SECRET }),
    planFixture({ goalId: elsewhere.id }),
  ]);

  const [ownStep, deeperStep, thread] = await Promise.all([
    libraryStepFixture({ lessonId: lesson.id }),
    libraryStepFixture({ lessonId: deeper.id }),
    prisma.orm.public.LessonQuestionThread.create({ libraryLessonId: lessonId, userId }),
    lessonSkillFixture({ lessonId: lesson.id, skillId: skill.id }),
    lessonSkillFixture({ lessonId: deeper.id, skillId: taught.skillId }),
  ]);

  const question = await prisma.orm.public.LessonQuestion.create({
    answer: SECRET,
    contextKind: "lesson",
    contextSnapshot: { screen: SECRET },
    goalId,
    question: SECRET,
    requestFingerprint: "test",
    requestId: crypto.randomUUID(),
    threadId: thread.id,
  });

  // Questions are the team's by their skill too, and by the skill made for a mistake.
  const items = await Promise.all(
    [taught.skillId, skill.id].map((skillId) => itemFixture({ skillId })),
  );

  const saved = { goalId: elsewhere.id, title: SECRET, userId };
  const line = { model: "test", promptVersion: "test", runId: "test", text: SECRET, userId };

  await Promise.all([
    prisma.orm.public.Mistake.createAndCount(
      [ownStep, deeperStep].map((step) => ({
        snapshot: { question: SECRET },
        stepId: step.id,
        userId,
      })),
    ),
    prisma.orm.public.MistakePracticeRound.create({
      id: crypto.randomUUID(),
      localDate: new Date(),
      mistakeIds: [missed.id],
      scope: "all",
      steps: [{ retry: SECRET }],
      userId,
    }),
    prisma.orm.public.ModelGrade.createAndCount(
      [stepId, ...items.map((item) => item.id)].map((questionId) => ({
        questionId,
        result: { feedback: SECRET },
        userId,
      })),
    ),
    // "Go deeper" in a plan of their own can take a lesson that was written from the team's.
    prisma.transaction(async (tx) => {
      const change = await tx.orm.public.PlanChange.create({
        kind: "deepen",
        payload: { lessons: [{ id: deeper.id, title: SECRET }] },
        planId: plan.id,
        reason: "Asked for more",
      });

      await tx.orm.public.PlanChangeSnapshot.create({
        changeId: change.id,
        plan: { items: [{ lessonId: deeper.id, title: SECRET }] },
      });
    }),
    prisma.orm.public.SavedLesson.createAndCount(
      [lessonId, lesson.id].map((id) => ({ ...saved, lessonId: id })),
    ),
    prisma.orm.public.SavedMindMap.createAndCount([
      { ...saved, kind: "chapter", targetId: chapterId },
      { ...saved, kind: "lesson", targetId: lessonId },
    ]),
    prisma.orm.public.StepExampleLine.create({ ...line, contextKey: "test", stepId }),
    prisma.orm.public.LearnerSaying.create({
      source: "buddy",
      sourceRef: question.id,
      text: SECRET,
      userId,
    }),
    memoryFactFixture({ sourceRef: { id: question.id, kind: "chat" }, statement: SECRET, userId }),
    planItemFixture({ lessonId: deeper.id, planId: plan.id, titleSnapshot: SECRET }),
    studySessionBlockFixture({ ...block, lessonId, position: 0 }),
    studySessionBlockFixture({ ...block, position: 1 }),
    studySessionBlockFixture({ ...block, lessonId: deeper.id, position: 2 }),
    learningEventFixture({ contentIds: { lessonId }, titleSnapshot: SECRET, userId }),
    learningEventFixture({ contentIds: { chapterId }, titleSnapshot: SECRET, userId }),
    learningEventFixture({ contentIds: { lessonId: deeper.id }, titleSnapshot: SECRET, userId }),
    learningEventFixture({ goalId, titleSnapshot: SECRET, userId }),
  ]);
}

/** SQL text this file wrote, with no value in it. */
const raw = (text: string) => new Sql([text], []);

/** What belongs to a person through another row of theirs, by how it's found. */
const HELD_THROUGH = {
  lesson_questions: "JOIN lesson_question_threads p ON p.id = t.thread_id",
  plan_change_snapshots:
    "JOIN plan_changes c ON c.id = t.change_id JOIN plans held ON held.id = c.plan_id JOIN goals p ON p.id = held.goal_id",
  plan_changes: "JOIN plans held ON held.id = t.plan_id JOIN goals p ON p.id = held.goal_id",
  plan_items: "JOIN plans held ON held.id = t.plan_id JOIN goals p ON p.id = held.goal_id",
  plans: "JOIN goals p ON p.id = t.goal_id",
  study_session_blocks: "JOIN study_sessions p ON p.id = t.session_id",
};

/** Every table that holds rows of a person's, and how theirs are found in it. */
async function findOwnTables(userId: string): Promise<{ from: Sql; table: string }[]> {
  const owned = await queryRows(
    sql`
    SELECT columns.column_name AS column, columns.table_name AS table
    FROM information_schema.columns columns
    JOIN information_schema.tables tables USING (table_schema, table_name)
    WHERE columns.table_schema = 'public' AND tables.table_type = 'BASE TABLE'
      AND columns.column_name IN ('user_id', 'owner_id')
  `,
    { column: "pg/text@1", table: "pg/text@1" },
  );

  return [
    ...owned.map(({ column, table }) => ({
      from: sql`${raw(`"${table}" t WHERE t.${column}::text`)} = ${userId}::text`,
      table,
    })),
    ...Object.entries(HELD_THROUGH).map(([table, join]) => ({
      from: sql`${raw(`${table} t ${join} WHERE p.user_id::text`)} = ${userId}::text`,
      table,
    })),
  ];
}

async function findNames(reads: readonly Sql[]) {
  const all = reads.reduce((joined, read) => sql`${joined} UNION ALL ${read}`);
  const kept = await queryRows(sql`SELECT DISTINCT name FROM (${all}) kept`, { name: "pg/text@1" });
  return kept.map(({ name }) => name).toSorted();
}

/** Every table with a row of this person's that still says `words`, whatever wrote it. */
export async function findWordsKept(kept: { userId: string; words: string }) {
  const tables = await findOwnTables(kept.userId);

  return findNames(
    tables.map(
      ({ from, table }) =>
        sql`SELECT ${table}::text AS name FROM ${from} AND strpos(t::text, ${kept.words}::text) > 0`,
    ),
  );
}

/**
 * The JSON columns of a person's rows, split by whether this person's say `words`. What a JSON
 * column holds isn't in the schema, so one nobody put in `studied` could keep the team's words
 * while `findWordsKept` finds nothing.
 */
export async function splitJsonColumns(kept: { userId: string; words: string }) {
  const [tables, columns] = await Promise.all([
    findOwnTables(kept.userId),
    queryRows(
      sql`
      SELECT column_name AS column, table_name AS table FROM information_schema.columns
      WHERE table_schema = 'public' AND data_type IN ('json', 'jsonb')
    `,
      { column: "pg/text@1", table: "pg/text@1" },
    ),
  ]);

  const own = tables.flatMap(({ from, table }) =>
    columns
      .filter((column) => column.table === table)
      .map(({ column }) => ({ column, from, name: `${table}.${column}` })),
  );

  const filled = await findNames(
    own.map(
      ({ column, from, name }) =>
        sql`SELECT ${name}::text AS name FROM ${from} AND strpos(t.${raw(column)}::text, ${kept.words}::text) > 0`,
    ),
  );

  const names = [...new Set(own.map(({ name }) => name))].toSorted();
  return { empty: names.filter((name) => !filled.includes(name)), filled };
}
