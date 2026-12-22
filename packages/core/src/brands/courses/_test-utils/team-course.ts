import { prisma } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { goalFixture, planFixture, planItemFixture } from "@zoonk/testing/fixtures/goals";
import { learningEventFixture } from "@zoonk/testing/fixtures/learning-events";
import { lessonSkillFixture, libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { libraryStepFixture } from "@zoonk/testing/fixtures/library-steps";
import { memoryFactFixture, memoryInsightFixture } from "@zoonk/testing/fixtures/memory";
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
    prisma.subscription.create({
      data: { plan: "brand", referenceId: organizationId, status: "active" },
    }),
  ]);

  await prisma.brandDocument.create({
    data: {
      audience: "team",
      organizationId,
      origin: "upload",
      sources: { create: { sourceId: source.id } },
      title: "Workshop playbook.pdf",
      url: FILE,
    },
  });

  const target = { id: crypto.randomUUID(), kind: "team" } as const;

  await prisma.$transaction((tx) =>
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
  const { id: goalId } = await prisma.goal.findFirstOrThrow({ where: { userId } });

  const [session, elsewhere, taught] = await Promise.all([
    studySessionFixture({ goalId, userId }),
    goalFixture({ userId }),
    prisma.lessonSkill.findFirstOrThrow({ where: { lessonId } }),
  ]);

  const block = { payload: { title: SECRET }, sessionId: session.id };

  const missed = await prisma.mistake.create({
    data: { snapshot: { question: SECRET }, stepId, userId },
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
    prisma.lessonQuestionThread.create({ data: { libraryLessonId: lessonId, userId } }),
    lessonSkillFixture({ lessonId: lesson.id, skillId: skill.id }),
    lessonSkillFixture({ lessonId: deeper.id, skillId: taught.skillId }),
  ]);

  const question = await prisma.lessonQuestion.create({
    data: {
      answer: SECRET,
      contextKind: "lesson",
      contextSnapshot: {},
      goalId,
      question: SECRET,
      requestFingerprint: "test",
      requestId: crypto.randomUUID(),
      threadId: thread.id,
    },
  });

  // Questions are the team's by their skill too, and by the skill made for a mistake.
  const items = await Promise.all(
    [taught.skillId, skill.id].map((skillId) => itemFixture({ skillId })),
  );

  const saved = { goalId: elsewhere.id, title: SECRET, userId };
  const line = { model: "test", promptVersion: "test", runId: "test", text: SECRET, userId };

  await Promise.all([
    prisma.mistake.createMany({
      data: [ownStep, deeperStep].map((step) => ({
        snapshot: { question: SECRET },
        stepId: step.id,
        userId,
      })),
    }),
    prisma.mistakePracticeRound.create({
      data: {
        id: crypto.randomUUID(),
        localDate: new Date(),
        mistakeIds: [missed.id],
        scope: "all",
        steps: [{ retry: SECRET }],
        userId,
      },
    }),
    prisma.modelGrade.createMany({
      data: [stepId, ...items.map((item) => item.id)].map((questionId) => ({
        questionId,
        result: { feedback: SECRET },
        userId,
      })),
    }),
    // "Go deeper" in a plan of their own can take a lesson that was written from the team's.
    prisma.planChange.create({
      data: {
        kind: "deepen",
        payload: { lessons: [{ id: deeper.id, title: SECRET }] },
        planId: plan.id,
        reason: "Asked for more",
        snapshot: { create: { plan: { items: [{ lessonId: deeper.id, title: SECRET }] } } },
      },
    }),
    prisma.savedLesson.createMany({
      data: [lessonId, lesson.id].map((id) => ({ ...saved, lessonId: id })),
    }),
    prisma.savedMindMap.createMany({
      data: [
        { ...saved, kind: "chapter", targetId: chapterId },
        { ...saved, kind: "lesson", targetId: lessonId },
      ],
    }),
    prisma.stepExampleLine.create({ data: { ...line, contextKey: "test", stepId } }),
    prisma.learnerSaying.create({
      data: { source: "buddy", sourceRef: question.id, text: SECRET, userId },
    }),
    memoryFactFixture({ sourceRef: { id: question.id, kind: "chat" }, statement: SECRET, userId }),
    memoryInsightFixture({ goalId, message: SECRET, userId }),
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

/** What belongs to a person through another row of theirs, by how it's found. */
const HELD_THROUGH = [
  "SELECT 'study_session_blocks' FROM study_session_blocks t JOIN study_sessions p ON p.id = t.session_id",
  "SELECT 'lesson_questions' FROM lesson_questions t JOIN lesson_question_threads p ON p.id = t.thread_id",
  "SELECT 'plan_items' FROM plan_items t JOIN plans held ON held.id = t.plan_id JOIN goals p ON p.id = held.goal_id",
  "SELECT 'plan_changes' FROM plan_changes t JOIN plans held ON held.id = t.plan_id JOIN goals p ON p.id = held.goal_id",
  "SELECT 'plan_change_snapshots' FROM plan_change_snapshots t JOIN plan_changes c ON c.id = t.change_id JOIN plans held ON held.id = c.plan_id JOIN goals p ON p.id = held.goal_id",
  "SELECT 'plans' FROM plans t JOIN goals p ON p.id = t.goal_id",
];

/** Every table with a row of this person's that still says `words`, whatever wrote it. */
export async function findWordsKept({ userId, words }: { userId: string; words: string }) {
  const owned = await prisma.$queryRaw<{ column: string; table: string }[]>`
    SELECT columns.column_name AS column, columns.table_name AS table
    FROM information_schema.columns columns
    JOIN information_schema.tables tables USING (table_schema, table_name)
    WHERE columns.table_schema = 'public' AND tables.table_type = 'BASE TABLE'
      AND columns.column_name IN ('user_id', 'owner_id')
  `;

  const reads = [
    ...owned.map(
      ({ column, table }) => `SELECT '${table}' FROM "${table}" t WHERE t.${column}::text = $1`,
    ),
    ...HELD_THROUGH.map((read) => `${read} WHERE p.user_id::text = $1`),
  ];

  const kept = await prisma.$queryRawUnsafe<{ table: string }[]>(
    `SELECT DISTINCT kept.name AS table FROM (${reads
      .map((read) => `${read.replace(" FROM", " AS name FROM")} AND strpos(t::text, $2) > 0`)
      .join(" UNION ALL ")}) kept`,
    userId,
    words,
  );

  return kept.map(({ table }) => table).toSorted();
}
