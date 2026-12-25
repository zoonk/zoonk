import { type Lesson, db, eq, foundRow, sql, tables } from "@zoonk/db";
import { goalFixture, planFixture, planItemFixture } from "@zoonk/testing/fixtures/goals";
import {
  heldBackDraftFixture,
  lessonSkillFixture,
  libraryLessonFixture,
} from "@zoonk/testing/fixtures/library-lessons";
import { libraryStepFixture } from "@zoonk/testing/fixtures/library-steps";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { waitForBlockedStatement } from "../../_test-utils/learner-lock";
import { markPlansChanged } from "../../learner/_utils/mark-learner-changed";
import { holdBackLessonDraft } from "../generation/hold-back-lesson";
import {
  type LessonScreenToSave,
  saveLessonContent,
  stageLessonVersion,
} from "./_utils/save-lesson-content";

const WRITERS = ["holdback", "publish", "version"] as const;
type Writer = (typeof WRITERS)[number];

function screen(invalidSource = false): LessonScreenToSave {
  return {
    citation: invalidSource ? { page: 1, sourceId: crypto.randomUUID() } : null,
    content: { text: "One whole is two halves.", title: "Halves" },
    kind: "explanation",
    mathItem: null,
    provenance: {
      generatedAt: new Date(),
      model: "test/fixture",
      promptVersion: "test",
      runId: crypto.randomUUID(),
      sources: [],
    },
    skillId: null,
  };
}

async function dependentPlan({
  lessonId,
  skillId,
  userId,
}: {
  lessonId?: string;
  skillId?: string;
  userId: string;
}) {
  const goal = await goalFixture({ userId });
  const plan = await planFixture({ goalId: goal.id, sourceSkillIds: skillId ? [skillId] : [] });
  const item = lessonId ? await planItemFixture({ lessonId, planId: plan.id }) : null;
  return { goal, item, plan };
}

async function fixture(writer: Writer) {
  const [user, skill] = await Promise.all([userFixture(), skillFixture()]);
  const workflowRunId = crypto.randomUUID();

  const lesson = await libraryLessonFixture({
    contentRunId: workflowRunId,
    contentStatus: writer === "version" ? "completed" : "running",
    heldBackDrafts: [heldBackDraftFixture(), heldBackDraftFixture()],
  });

  const [{ goal, item, plan }, step] = await Promise.all([
    dependentPlan({ lessonId: lesson.id, userId: user.id }),
    libraryStepFixture({ lessonId: lesson.id, version: 1 }),
    lessonSkillFixture({ lessonId: lesson.id, skillId: skill.id }),
  ]);

  const session = await studySessionFixture({ goalId: goal.id, userId: user.id });
  const block = await studySessionBlockFixture({ lessonId: lesson.id, sessionId: session.id });
  return { block, item: item!, lesson, plan, skill, step, user, workflowRunId };
}

function write({
  invalid = false,
  lesson,
  stale = false,
  workflowRunId,
  writer,
}: {
  invalid?: boolean;
  lesson: Lesson;
  stale?: boolean;
  workflowRunId: string;
  writer: Writer;
}) {
  if (writer === "holdback") {
    return holdBackLessonDraft({
      lessonId: lesson.id,
      model: invalid ? "invalid\u0000model" : "test/fixture",
      problems: [{ problem: "The answer is incorrect.", screen: 0 }],
      workflowRunId: stale ? crypto.randomUUID() : workflowRunId,
    });
  }

  const input = {
    language: "en",
    lessonId: lesson.id,
    screens: [screen(invalid)],
    summary: { ideas: [{ text: "One whole is two halves." }], shape: "hub" as const },
  };

  if (writer === "publish") {
    return saveLessonContent({
      ...input,
      workflowRunId: stale ? crypto.randomUUID() : workflowRunId,
    });
  }

  return stageLessonVersion({ ...input, replaces: stale ? 0 : 1 });
}

async function inputVersion(planId: string) {
  const plan = foundRow(await db.query.plans.findFirst({ where: { id: planId } }));
  return plan.inputVersion;
}

async function unchanged(context: Awaited<ReturnType<typeof fixture>>) {
  await expect(inputVersion(context.plan.id)).resolves.toBe(0);

  await expect(
    db.query.lessons.findFirst({ where: { id: context.lesson.id } }).then(foundRow),
  ).resolves.toStrictEqual(context.lesson);

  await expect(
    db.query.steps.findMany({ where: { lessonId: context.lesson.id } }),
  ).resolves.toStrictEqual([context.step]);

  await expect(
    db.query.planItems.findFirst({ where: { id: context.item.id } }).then(foundRow),
  ).resolves.toStrictEqual(context.item);

  await expect(
    db.query.studySessionBlocks.findFirst({ where: { id: context.block.id } }).then(foundRow),
  ).resolves.toStrictEqual(context.block);
}

describe("lesson writer plan marks", () => {
  it.each(WRITERS)(
    "%s changes the plans reading the lesson, guests' included, only when it takes the lesson away",
    async (writer) => {
      const context = await fixture(writer);
      const [guest, outsider] = await Promise.all([userFixture(), userFixture()]);
      await db.update(tables.users).set({ isAnonymous: true }).where(eq(tables.users.id, guest.id));

      const [second, guestPlan, unrelated] = await Promise.all([
        dependentPlan({ skillId: context.skill.id, userId: context.user.id }),
        dependentPlan({ lessonId: context.lesson.id, skillId: context.skill.id, userId: guest.id }),
        dependentPlan({ userId: outsider.id }),
      ]);

      await expect(write({ ...context, writer })).resolves.not.toBeNull();

      const marks = writer === "holdback" ? 1 : 0;

      await expect(
        Promise.all(
          [context, second, guestPlan, unrelated].map(({ plan }) => inputVersion(plan.id)),
        ),
      ).resolves.toStrictEqual([marks, marks, marks, 0]);

      await expect(
        db.query.planItems.findFirst({ where: { id: context.item.id } }),
      ).resolves.toStrictEqual(writer === "holdback" ? undefined : context.item);

      await expect(
        db.query.studySessionBlocks.findFirst({ where: { id: context.block.id } }).then(foundRow),
      ).resolves.toMatchObject({
        status: writer === "holdback" ? "skipped" : context.block.status,
      });

      await expect(
        db.query.steps
          .findFirst({
            orderBy: { version: "desc" },
            where: { lessonId: context.lesson.id, retiredAt: { isNull: true } },
          })
          .then(foundRow),
      ).resolves.toMatchObject({
        staged: writer === "version",
        version: writer === "holdback" ? 1 : 2,
      });
    },
  );

  it.each(WRITERS)(
    "%s rejects stale claims or versions without a committed mark",
    async (writer) => {
      const context = await fixture(writer);

      await expect(write({ ...context, stale: true, writer })).resolves.toBeNull();

      await unchanged(context);
    },
  );

  it.each(WRITERS)("%s rolls back admission when the real domain write fails", async (writer) => {
    const context = await fixture(writer);

    /** A missing source violates the step FK; NUL is invalid in PostgreSQL JSONB held-back drafts. */
    await expect(write({ ...context, invalid: true, writer })).rejects.toThrow();

    await unchanged(context);
  });

  it.each(WRITERS)("%s changes nothing when it loses a race for the lesson", async (writer) => {
    const context = await fixture(writer);
    const locked = Promise.withResolvers<number>();
    const resume = Promise.withResolvers<null>();

    const first = db.transaction(async (tx) => {
      await markPlansChanged(tx, { planIds: [context.plan.id] });

      await tx.execute(
        sql`SELECT id FROM library_lessons WHERE id = ${context.lesson.id}::uuid FOR UPDATE`,
      );

      const {
        rows: [backend],
      } = await tx.execute<{ pid: number }>(sql`SELECT pg_backend_pid() AS pid`);

      locked.resolve(backend!.pid);
      await resume.promise;

      if (writer === "version") {
        await tx
          .update(tables.steps)
          .set({ version: 2 })
          .where(eq(tables.steps.id, context.step.id));
      } else {
        await tx
          .update(tables.lessons)
          .set({ contentRunId: crypto.randomUUID() })
          .where(eq(tables.lessons.id, context.lesson.id));
      }
    });

    const pid = await locked.promise;
    const attempt = write({ ...context, writer });

    try {
      await waitForBlockedStatement(
        pid,
        writer === "holdback" ? /FROM plans AS plan[\s\S]*FOR UPDATE/u : /FROM library_lessons/u,
      );
    } finally {
      resume.resolve(null);
      const outcomes = await Promise.allSettled([first, attempt]);

      for (const outcome of outcomes) {
        expect(outcome.status).toBe("fulfilled");
      }
    }

    await expect(attempt).resolves.toBeNull();

    await expect(
      db.query.plans.findFirst({ where: { id: context.plan.id } }).then(foundRow),
    ).resolves.toMatchObject({ inputVersion: context.plan.inputVersion + 1 });

    await expect(
      db.$count(tables.steps, eq(tables.steps.lessonId, context.lesson.id)),
    ).resolves.toBe(1);

    await expect(
      db.query.planItems.findFirst({ where: { id: context.item.id } }).then(foundRow),
    ).resolves.toStrictEqual(context.item);

    await expect(
      db.query.studySessionBlocks.findFirst({ where: { id: context.block.id } }).then(foundRow),
    ).resolves.toStrictEqual(context.block);
  });
});
