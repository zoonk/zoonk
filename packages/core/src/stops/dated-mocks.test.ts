import { randomUUID } from "node:crypto";
import { interpretPlanEdit } from "@zoonk/ai/tasks/plans/plan-edit-intent";
import { db, eq, foundRow, matching, sameAs, tables } from "@zoonk/db";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { describe, expect, it, vi } from "vitest";
import { freezeClock } from "../_test-utils/frozen-clock";
import { CGU } from "../exams/mocks/_test-utils/cgu-written";
import { planRequest } from "../lesson-questions/_test-utils/plan-request";
import { proposeTutorPlanChange } from "../lesson-questions/propose-tutor-plan-change";
import { changeGoalPath } from "../plans/change-goal-plan";
import { decidePathChange } from "../plans/path/decide-path-change";
import { parsePlanSettings } from "../plans/path/plan-state";
import { PATH_ZONE, pathGoalFixture, settleItems } from "./_test-utils/path-goal";
import { expectStudy } from "./_test-utils/play-stop";
import { deferMock } from "./defer-mock";
import { getGoalNext } from "./get-goal-next";
import { skipStop } from "./skip-stop";
import { startStop } from "./start-stop";

const TUESDAY = new Date("2026-09-29T12:00:00Z");
const THURSDAY = new Date("2026-10-01T12:00:00Z");
const FRIDAY = new Date("2026-10-02T12:00:00Z");

/** A learner with Plus preparing for an exam on `targetDate`, in the second block of their path. */
async function examGoal({ days, targetDate }: { days: 1 | 2; targetDate: string }) {
  vi.setSystemTime(TUESDAY);

  const blueprint = await examBlueprintFixture({
    structure: {
      formats: [],
      mock: {
        adaptive: false,
        citations: [],
        order: null,
        scoring: { description: "How it's scored", method: "raw" },
        sections:
          days === 2
            ? (CGU.mock?.sections ?? []).map((section) => ({
                ...section,
                day: section.kind === "written" ? 1 : 2,
              }))
            : [{ day: null, kind: "objective", minutes: 30, name: "Math", questions: 18 }],
        timeLimitMinutes: 30,
        totalQuestions: 18,
      },
      rules: [],
      subjects: [],
    },
  });

  const fixture = await pathGoalFixture({
    chapters: [{ lessons: 9, title: "Algebra" }],
    goal: {
      examBlueprintId: blueprint.id,
      kind: "exam",
      targetDate: new Date(`${targetDate}T00:00:00Z`),
    },
  });

  await Promise.all([
    db
      .update(tables.items)
      .set({ examBlueprintId: blueprint.id })
      .where(matching.items({ skillId: { in: fixture.skills.map((skill) => skill.id) } })),
    db
      .insert(tables.subscriptions)
      .values({ plan: "plus", provider: "zoonk", referenceId: fixture.user.id, status: "active" }),
  ]);

  const firstBlock = fixture.items.find((item) => item.kind !== "lesson")?.position ?? 0;

  await settleItems({
    ids: fixture.items.filter((item) => item.position <= firstBlock).map((item) => item.id),
  });

  return fixture;
}

/** The buddy's answer to a question in the goal's plan conversation, mid-generation. */
async function buddyAnswer({ goalId, userId }: { goalId: string; userId: string }) {
  const thread = foundRow(
    await db
      .insert(tables.lessonQuestionThreads)
      .values({ goalId, kind: "plan", userId })
      .returning(),
  );

  const question = foundRow(
    await db
      .insert(tables.lessonQuestions)
      .values({
        contextKind: "plan",
        contextSnapshot: {},
        generationRevision: 1,
        goalId,
        question: "No practice this week, and mocks on Thursday and Friday",
        requestFingerprint: randomUUID(),
        requestId: randomUUID(),
        status: "running",
        threadId: thread.id,
      })
      .returning(),
  );

  return { questionId: question.id, revision: 1 };
}

async function readNext(goalId: string) {
  const read = await getGoalNext({ goalId, timeZone: PATH_ZONE });
  return expectStudy(read.status === "ready" ? read.next : undefined);
}

function blockKinds(next: Awaited<ReturnType<typeof readNext>>) {
  return next.block.stops.map((stop) => stop.kind);
}

async function readTurns(planId: string) {
  const plan = foundRow(await db.query.plans.findFirst({ where: { id: planId } }));
  return parsePlanSettings(plan.settings).mocks.turns;
}

describe("mocks a learner dates through the buddy", () => {
  it("takes practice out of the blocks and puts the exam's paper days on the days named, beside the block", async () => {
    freezeClock();
    const { goal, plan, user } = await examGoal({ days: 2, targetDate: "2026-11-15" });
    const before = await readNext(goal.id);

    expect(blockKinds(before)).toContain("practice");

    const result = await proposeTutorPlanChange({
      ...(await buddyAnswer({ goalId: goal.id, userId: user.id })),
      requests: [
        planRequest({ amount: "off", kind: "setPractice" }),
        planRequest({ days: ["thursday", "friday"], kind: "addMockTurns" }),
      ],
    });

    expect(interpretPlanEdit).not.toHaveBeenCalled();

    expect(result).toMatchObject({
      change: {
        operations: [
          { amount: "off", kind: "setPractice", until: null },
          {
            kind: "addMockTurns",
            turns: [
              { day: 1, from: "2026-10-01" },
              { day: 2, from: "2026-10-02" },
            ],
          },
        ],
      },
      entries: [
        { kind: "setPractice", result: "included" },
        { dates: ["2026-10-01", "2026-10-02"], kind: "addMockTurns", result: "included" },
      ],
      status: "proposed",
    });

    if (result.status !== "proposed") {
      return;
    }

    await expect(
      decidePathChange({
        changeId: result.change.id,
        decision: { quote: result.change.quote, status: "applied", timeZone: PATH_ZONE },
        goalId: goal.id,
      }),
    ).resolves.toMatchObject({ change: { status: "applied" }, status: "updated" });

    const after = await readNext(goal.id);

    expect(blockKinds(after)).not.toContain("practice");
    expect(after.nextKey).toBe(before.nextKey);
    expect(after.datedMock).toBeNull();

    vi.setSystemTime(THURSDAY);
    const thursday = await readNext(goal.id);
    const turnKey = thursday.datedMock?.key ?? "";

    expect(turnKey).toMatch(/^datedMock:/u);
    expect(thursday).toMatchObject({ datedMock: { kind: "mock" }, nextKey: turnKey });
    expect(blockKinds(thursday)).toStrictEqual(blockKinds(after));

    await expect(
      deferMock({ goalId: goal.id, stopKey: turnKey, timeZone: PATH_ZONE }),
    ).resolves.toMatchObject({ next: { datedMock: null }, status: "ready" });

    // Friday already has its own dated mock, so Thursday's gives way to it rather than doubling up.
    await expect(readTurns(plan.id)).resolves.toMatchObject([{ day: 2, from: "2026-10-02" }]);

    vi.setSystemTime(FRIDAY);
    const friday = await readNext(goal.id);
    const fridayKey = friday.datedMock?.key ?? "";

    expect(fridayKey).not.toBe(turnKey);
    expect(friday.nextKey).toBe(fridayKey);

    await expect(
      skipStop({ goalId: goal.id, stopKey: fridayKey, timeZone: PATH_ZONE }),
    ).resolves.toMatchObject({ status: "skipped" });

    await expect(readNext(goal.id)).resolves.toMatchObject({ datedMock: null });
    await expect(readTurns(plan.id)).resolves.toStrictEqual([]);
  });

  it("refuses a full mock in the exam's last days, from the buddy or the plan screen", async () => {
    freezeClock();
    const { goal, plan, user } = await examGoal({ days: 1, targetDate: "2026-11-15" });

    await expect(
      proposeTutorPlanChange({
        ...(await buddyAnswer({ goalId: goal.id, userId: user.id })),
        requests: [planRequest({ days: ["2026-11-13"], kind: "addMockTurns" })],
      }),
    ).resolves.toStrictEqual({
      entries: [{ kind: "addMockTurns", result: "tooCloseToExam" }],
      status: "notUnderstood",
    });

    await expect(
      changeGoalPath({
        goalId: goal.id,
        input: {
          operations: [{ kind: "addMockTurns", turns: [{ day: null, from: "2026-11-13" }] }],
        },
      }),
    ).resolves.toStrictEqual({ error: "tooCloseToExam", status: "invalid" });

    await expect(readTurns(plan.id)).resolves.toStrictEqual([]);
  });

  it("keeps a dated mock the learner already skipped out when an unrelated change is undone", async () => {
    freezeClock();
    const { goal, plan } = await examGoal({ days: 1, targetDate: "2026-11-15" });

    await expect(
      changeGoalPath({
        goalId: goal.id,
        input: {
          operations: [{ kind: "addMockTurns", turns: [{ day: null, from: "2026-10-01" }] }],
        },
      }),
    ).resolves.toMatchObject({ status: "applied" });

    const harder = await changeGoalPath({
      goalId: goal.id,
      input: { operations: [{ bias: "harder", kind: "setDifficultyBias" }] },
    });

    if (harder.status !== "applied") {
      throw new Error(`Expected the change to apply, got ${harder.status}`);
    }

    vi.setSystemTime(THURSDAY);
    const thursday = await readNext(goal.id);

    await expect(
      skipStop({ goalId: goal.id, stopKey: thursday.datedMock?.key ?? "", timeZone: PATH_ZONE }),
    ).resolves.toMatchObject({ status: "skipped" });

    await expect(
      decidePathChange({
        changeId: harder.changeId,
        decision: { status: "undone", timeZone: PATH_ZONE },
        goalId: goal.id,
      }),
    ).resolves.toMatchObject({ change: { status: "undone" }, status: "updated" });

    await expect(readTurns(plan.id)).resolves.toStrictEqual([]);
    await expect(readNext(goal.id)).resolves.toMatchObject({ datedMock: null });
  });

  it("keeps the second paper when the buddy moves it to another day", async () => {
    freezeClock();
    const { goal, user } = await examGoal({ days: 2, targetDate: "2026-11-15" });

    await expect(
      changeGoalPath({
        goalId: goal.id,
        input: {
          operations: [
            {
              kind: "addMockTurns",
              turns: [
                { day: 1, from: "2026-10-01" },
                { day: 2, from: "2026-10-02" },
              ],
            },
          ],
        },
      }),
    ).resolves.toMatchObject({ status: "applied" });

    const result = await proposeTutorPlanChange({
      ...(await buddyAnswer({ goalId: goal.id, userId: user.id })),
      requests: [
        planRequest({ days: ["friday"], kind: "removeMockTurns" }),
        planRequest({ days: ["saturday"], kind: "addMockTurns" }),
      ],
    });

    expect(result).toMatchObject({
      change: {
        operations: [
          { froms: ["2026-10-02"], kind: "removeMockTurns" },
          { kind: "addMockTurns", turns: [{ day: 2, from: "2026-10-03" }] },
        ],
      },
      status: "proposed",
    });
  });

  it("dates a mock against the exam date the same answer moves", async () => {
    freezeClock();
    const { goal, user } = await examGoal({ days: 1, targetDate: "2026-11-15" });

    const result = await proposeTutorPlanChange({
      ...(await buddyAnswer({ goalId: goal.id, userId: user.id })),
      requests: [
        planRequest({ date: "2026-12-20", kind: "setTargetDate" }),
        planRequest({ days: ["2026-11-14"], kind: "addMockTurns" }),
      ],
    });

    expect(result).toMatchObject({
      entries: expect.arrayContaining([
        { dates: ["2026-11-14"], kind: "addMockTurns", result: "included" },
      ]),
      status: "proposed",
    });
  });

  it("brings a dated mock back when the learner undoes taking it out", async () => {
    freezeClock();
    const { goal, plan } = await examGoal({ days: 1, targetDate: "2026-11-15" });
    const thursday = [{ day: null, from: "2026-10-01" }];

    await expect(
      changeGoalPath({
        goalId: goal.id,
        input: { operations: [{ kind: "addMockTurns", turns: thursday }] },
      }),
    ).resolves.toMatchObject({ status: "applied" });

    const dated = await readTurns(plan.id);

    const removed = await changeGoalPath({
      goalId: goal.id,
      input: { operations: [{ froms: ["2026-10-01"], kind: "removeMockTurns" }] },
    });

    if (removed.status !== "applied") {
      throw new Error(`Expected the change to apply, got ${removed.status}`);
    }

    await expect(readTurns(plan.id)).resolves.toStrictEqual([]);

    await expect(
      decidePathChange({
        changeId: removed.changeId,
        decision: { status: "undone", timeZone: PATH_ZONE },
        goalId: goal.id,
      }),
    ).resolves.toMatchObject({ change: { status: "undone" }, status: "updated" });

    await expect(readTurns(plan.id)).resolves.toStrictEqual(dated);
  });

  it("brings a day's mock back when the learner undoes putting another paper on that day", async () => {
    freezeClock();
    const { goal, plan } = await examGoal({ days: 2, targetDate: "2026-11-15" });

    await expect(
      changeGoalPath({
        goalId: goal.id,
        input: { operations: [{ kind: "addMockTurns", turns: [{ day: 2, from: "2026-10-01" }] }] },
      }),
    ).resolves.toMatchObject({ status: "applied" });

    const dated = await readTurns(plan.id);

    const replaced = await changeGoalPath({
      goalId: goal.id,
      input: { operations: [{ kind: "addMockTurns", turns: [{ day: 1, from: "2026-10-01" }] }] },
    });

    if (replaced.status !== "applied") {
      throw new Error(`Expected the change to apply, got ${replaced.status}`);
    }

    await expect(readTurns(plan.id)).resolves.toMatchObject([{ day: 1, from: "2026-10-01" }]);

    await expect(
      decidePathChange({
        changeId: replaced.changeId,
        decision: { status: "undone", timeZone: PATH_ZONE },
        goalId: goal.id,
      }),
    ).resolves.toMatchObject({ change: { status: "undone" }, status: "updated" });

    await expect(readTurns(plan.id)).resolves.toStrictEqual(dated);
  });

  it("keeps a started dated mock through a skip and an undo, so its day gets no second paper", async () => {
    freezeClock();
    const { goal, plan } = await examGoal({ days: 1, targetDate: "2026-11-15" });
    const today = [{ day: null, from: "2026-09-29" }];

    // The paper the sitting asks is written: its questions are kept for mocks.
    await db
      .update(tables.items)
      .set({ mockOnly: true })
      .where(matching.items({ examBlueprintId: sameAs(goal.examBlueprintId) }));

    const dated = await changeGoalPath({
      goalId: goal.id,
      input: { operations: [{ kind: "addMockTurns", turns: today }] },
    });

    if (dated.status !== "applied") {
      throw new Error(`Expected the change to apply, got ${dated.status}`);
    }

    const next = await readNext(goal.id);
    const input = { goalId: goal.id, stopKey: next.datedMock?.key ?? "", timeZone: PATH_ZONE };

    await expect(startStop(input)).resolves.toMatchObject({ status: "started" });

    await expect(
      decidePathChange({
        changeId: dated.changeId,
        decision: { status: "undone", timeZone: PATH_ZONE },
        goalId: goal.id,
      }),
    ).resolves.toMatchObject({ change: { status: "undone" }, status: "updated" });

    await expect(readTurns(plan.id)).resolves.toMatchObject([{ blockId: expect.any(String) }]);
    await expect(skipStop(input)).resolves.toMatchObject({ status: "skipped" });

    await expect(
      changeGoalPath({
        goalId: goal.id,
        input: { operations: [{ kind: "addMockTurns", turns: today }] },
      }),
    ).resolves.toMatchObject({ status: "unchanged" });

    await expect(readNext(goal.id)).resolves.toMatchObject({ datedMock: null });

    await expect(db.$count(tables.mockExams, eq(tables.mockExams.goalId, goal.id))).resolves.toBe(
      1,
    );
  });

  it("refuses a paper day the exam doesn't have, and a move into the exam's last days", async () => {
    freezeClock();
    const { goal, plan } = await examGoal({ days: 1, targetDate: "2026-10-03" });

    await expect(
      changeGoalPath({
        goalId: goal.id,
        input: { operations: [{ kind: "addMockTurns", turns: [{ day: 7, from: "2026-09-29" }] }] },
      }),
    ).resolves.toStrictEqual({ error: "badMockDay", status: "invalid" });

    await expect(
      changeGoalPath({
        goalId: goal.id,
        input: {
          operations: [{ kind: "addMockTurns", turns: [{ day: null, from: "2026-09-29" }] }],
        },
      }),
    ).resolves.toMatchObject({ status: "applied" });

    const next = await readNext(goal.id);

    expect(next.datedMock).toMatchObject({ paper: { canDefer: false } });

    await deferMock({
      day: null,
      goalId: goal.id,
      stopKey: next.datedMock?.key ?? "",
      timeZone: PATH_ZONE,
    });

    await expect(readTurns(plan.id)).resolves.toMatchObject([{ from: "2026-09-29" }]);
  });
});
