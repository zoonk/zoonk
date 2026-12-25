import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { describe, expect, it, vi } from "vitest";
import { freezeClock } from "../_test-utils/frozen-clock";
import { CGU } from "../exams/mocks/_test-utils/cgu-written";
import { finishAndSettle } from "../exams/mocks/_test-utils/settle-handed-in";
import { catchUpMockReplan } from "../plans/replan-after-mock";
import { readBlockPayload } from "../sessions/block-payload";
import {
  PATH_NOW,
  PATH_TODAY,
  PATH_ZONE,
  pathGoalFixture,
  pick,
  settleItems,
} from "./_test-utils/path-goal";
import { expectStudy, readNext, skippedStop, startedStop } from "./_test-utils/play-stop";
import { deferMock } from "./defer-mock";
import { getGoalNext } from "./get-goal-next";
import { startStop } from "./start-stop";
import { deferMockBodySchema } from "./stop-action-contract";

const FIRST_MOCK = 15;
const MOCK_KEY = `mock:${FIRST_MOCK}`;
const TEST_KEY = `test:${FIRST_MOCK}`;

function setClock() {
  freezeClock();
  vi.setSystemTime(PATH_NOW);
}

async function examGoalFixture({
  chapters = [9, 9, 9],
  plus,
  studied = FIRST_MOCK,
  written = false,
}: {
  chapters?: number[];
  plus: boolean;
  studied?: number;
  written?: boolean;
}) {
  const blueprint = await examBlueprintFixture({
    structure: {
      formats: [],
      mock: {
        adaptive: false,
        citations: [],
        order: null,
        scoring: { description: "How it's scored", method: "raw" },
        sections: written
          ? (CGU.mock?.sections ?? [])
              .toReversed()
              .map((section) => ({ ...section, day: section.kind === "written" ? 1 : 2 }))
          : [{ day: null, kind: "objective", minutes: 30, name: "Math", questions: 18 }],
        timeLimitMinutes: 30,
        totalQuestions: 18,
      },
      rules: [],
      subjects: [],
    },
  });

  const fixture = await pathGoalFixture({
    chapters: chapters.map((lessons, index) => ({ lessons, title: `Algebra ${index + 1}` })),
    goal: { examBlueprintId: blueprint.id, kind: "exam" },
  });

  await db
    .update(tables.items)
    .set({ examBlueprintId: blueprint.id, mockOnly: plus })
    .where(matching.items({ skillId: { in: fixture.skills.map((skill) => skill.id) } }));

  if (plus) {
    await db
      .insert(tables.subscriptions)
      .values({ plan: "plus", provider: "zoonk", referenceId: fixture.user.id, status: "active" });
  }

  const next = pick(
    fixture.items.filter(({ kind }) => kind === "lesson"),
    studied,
  );

  await settleItems({
    ids: fixture.items.filter((item) => item.position < next.position).map(({ id }) => id),
  });

  return { ...fixture, nextLessonKey: `lesson:${next.lessonId}` };
}

describe("a long task between two blocks", () => {
  it("offers the mock before the next block, and a skip passes it for good", async () => {
    setClock();
    const { goal, nextLessonKey } = await examGoalFixture({ plus: true });
    const next = await readNext(goal.id);

    expect(next).toMatchObject({
      block: { kind: "longTask", subject: null, title: null },
      following: { lessons: 3, title: "Algebra 2" },
      nextKey: MOCK_KEY,
      stage: { lessonsDone: 6, number: 2 },
    });

    expect(next.block.stops).toMatchObject([
      {
        canSkip: true,
        fullPaper: true,
        key: MOCK_KEY,
        kind: "mock",
        minutes: 30,
        number: 1,
        questions: 18,
      },
    ]);

    await expect(skippedStop({ goalId: goal.id, stopKey: MOCK_KEY })).resolves.toMatchObject({
      next: { block: { kind: "lessons" }, nextKey: nextLessonKey },
    });

    await expect(readNext(goal.id)).resolves.toMatchObject({ nextKey: nextLessonKey });

    await expect(db.$count(tables.mockExams, eq(tables.mockExams.goalId, goal.id))).resolves.toBe(
      0,
    );
  });

  it("waits for the block at hand to end, however many lessons were studied in it", async () => {
    setClock();
    const { goal, nextLessonKey } = await examGoalFixture({ plus: true, studied: 16 });

    await expect(readNext(goal.id)).resolves.toMatchObject({
      block: { kind: "lessons" },
      nextKey: nextLessonKey,
    });
  });

  it("opens the written day with its own name and clock without asking for a paper or starting one", async () => {
    setClock();
    const { goal } = await examGoalFixture({ plus: true, written: true });
    const read = await readNext(goal.id);

    expect(read.block.stops).toMatchObject([
      {
        minutes: 210,
        paper: { canDefer: true, day: 1 },
        questions: null,
        summary: "Short question · Long question",
        title: "Written test",
      },
    ]);

    await expect(readNext(goal.id)).resolves.toStrictEqual(read);

    await expect(db.$count(tables.mockExams, eq(tables.mockExams.goalId, goal.id))).resolves.toBe(
      0,
    );

    await expect(
      db.$count(
        tables.followUps,
        matching.followUps({ kind: "prepareMockSupply", userId: goal.userId }),
      ),
    ).resolves.toBe(0);

    await expect(
      db.$count(tables.writingAdmissions, eq(tables.writingAdmissions.userId, goal.userId)),
    ).resolves.toBe(0);
  });

  it("moves an open written paper past one block, even after a retry and a start from the old screen", async () => {
    setClock();
    const { goal } = await examGoalFixture({ plus: true, written: true });
    const goalId = goal.id;
    const current = await readNext(goalId);
    const fields = { goalId, stopKey: MOCK_KEY, timeZone: PATH_ZONE };

    await expect(deferMock(fields)).resolves.toMatchObject({ next: current });
    await expect(deferMock({ ...fields, day: 2 })).resolves.toMatchObject({ next: current });

    const request = { ...fields, day: 1 };
    const moved = await deferMock(request);

    expect(moved).toMatchObject({ next: { block: { kind: "lessons" } }, status: "ready" });
    await expect(deferMock(request)).resolves.toStrictEqual(moved);

    await expect(startStop(fields)).resolves.toMatchObject({ status: "changed" });

    const { block } = await readNext(goalId);

    for (const stop of block.stops) {
      // oxlint-disable-next-line no-await-in-loop -- Finish each stop in the order the learner sees it.
      await skippedStop({ goalId, stopKey: stop.key });
    }

    const next = await readNext(goalId);

    expect(next.block.stops).toMatchObject([
      { kind: "mock", minutes: 210, paper: { day: 1 }, title: "Written test" },
    ]);

    await expect(
      db.$count(tables.mockExams, matching.mockExams({ goalId, status: "active" })),
    ).resolves.toBe(0);
  });

  it.each([{}, { day: null }])(
    "moves a single-day paper with the native request %j",
    async (fields) => {
      setClock();
      const { goal } = await examGoalFixture({ plus: true });
      const body = deferMockBodySchema.parse({ ...fields, stopKey: MOCK_KEY, timeZone: PATH_ZONE });

      await expect(deferMock({ ...body, goalId: goal.id })).resolves.toMatchObject({
        next: { block: { kind: "lessons" } },
        status: "ready",
      });
    },
  );

  it("keeps the last paper in place when moving it would promise a sitting during rest", async () => {
    setClock();
    const { goal } = await examGoalFixture({ plus: true });
    const timeZone = "Pacific/Kiritimati";

    await db
      .update(tables.goals)
      .set({ targetDate: new Date("2026-10-05T00:00:00Z") })
      .where(eq(tables.goals.id, goal.id));

    const home = await readNext(goal.id);

    expect(home.block.stops).toMatchObject([{ paper: { canDefer: true } }]);

    await db.update(tables.goals).set({ timezone: timeZone }).where(eq(tables.goals.id, goal.id));

    const shown = await getGoalNext({ goalId: goal.id, timeZone });
    const current = expectStudy(shown.status === "ready" ? shown.next : undefined);

    expect(current.block.stops).toMatchObject([{ kind: "mock", paper: { canDefer: false } }]);

    await expect(
      deferMock({ day: null, goalId: goal.id, stopKey: MOCK_KEY, timeZone }),
    ).resolves.toMatchObject({ next: current });
  });

  it("serializes a move with Start and never moves a started clock", async () => {
    setClock();
    const { goal } = await examGoalFixture({ plus: true });
    const goalId = goal.id;
    const request = { goalId, stopKey: MOCK_KEY, timeZone: PATH_ZONE };

    const [started] = await Promise.all([startStop(request), deferMock({ ...request, day: null })]);

    const next = await readNext(goalId);
    const count = await db.$count(tables.mockExams, eq(tables.mockExams.goalId, goalId));
    const [stop] = next.block.stops;

    expect([
      { block: "longTask", count: 1, start: "started", status: "active" },
      { block: "lessons", count: 0, start: "changed", status: "todo" },
    ]).toContainEqual({
      block: next.block.kind,
      count,
      start: started.status,
      status: stop?.status,
    });

    await expect(deferMock({ ...request, day: null })).resolves.toMatchObject({ next });
  });

  it("starts the mock as the exam's whole paper with its real clock", async () => {
    setClock();
    const { goal } = await examGoalFixture({ plus: true });
    const { opening, stop } = await startedStop({ goalId: goal.id, stopKey: MOCK_KEY });
    const mock = foundRow(await db.query.mockExams.findFirst({ where: { goalId: goal.id } }));

    expect(opening).toMatchObject({ blockId: mock.blockId, kind: "mock" });
    expect(stop).toMatchObject({ fullPaper: true, kind: "mock", status: "active" });

    const resumed = await startedStop({ goalId: goal.id, stopKey: MOCK_KEY });

    expect(resumed.opening).toMatchObject({ blockId: mock.blockId });

    await expect(
      db.query.mockExams.findMany({ where: { goalId: goal.id } }),
    ).resolves.toMatchObject([{ id: mock.id, startedAt: mock.startedAt }]);

    expect(mock.conditions).toMatchObject({
      fullLength: true,
      sections: [{ minutes: 30, name: "Math", questions: 18 }],
    });
  });

  it("moves on to the next lessons once the mock is finished, and has the path follow its result", async () => {
    setClock();
    const { goal, nextLessonKey } = await examGoalFixture({ plus: true });
    const { opening } = await startedStop({ goalId: goal.id, stopKey: MOCK_KEY });
    const blockId = opening.kind === "mock" ? opening.blockId : "";

    await expect(
      finishAndSettle({ blockId, input: { timeZone: PATH_ZONE } }),
    ).resolves.toMatchObject({ status: "finished" });

    const owed = foundRow(
      await db.query.followUps.findFirst({
        where: { kind: "catchUpMockReplan", userId: goal.userId },
      }),
    );

    await catchUpMockReplan({ goalId: goal.id, timeZone: PATH_ZONE, userId: owed.userId });

    const [mock, plan] = await Promise.all([
      db.query.mockExams.findFirst({ where: { goalId: goal.id } }).then(foundRow),
      db.query.plans.findFirst({ where: { goalId: goal.id } }).then(foundRow),
    ]);

    expect(mock.status).toBe("finished");
    expect(plan.settings).toMatchObject({ mockReplan: { mockId: mock.id } });

    await expect(readNext(goal.id)).resolves.toMatchObject({
      block: { kind: "lessons" },
      nextKey: nextLessonKey,
    });

    await expect(
      db.query.studySessionBlocks.findFirst({ where: { id: blockId } }).then(foundRow),
    ).resolves.toMatchObject({
      finishedOn: PATH_TODAY,
      payload: { longTask: { kind: "mock", lessons: FIRST_MOCK } },
      status: "completed",
    });
  });

  it("gives a learner without mock exams the all-topic test in the same place", async () => {
    setClock();
    const { goal, skills } = await examGoalFixture({ plus: false });
    const next = await readNext(goal.id);

    expect(next.block.stops).toMatchObject([
      { canSkip: true, fullPaper: false, key: TEST_KEY, kind: "test", number: 1 },
    ]);

    const { opening, stop } = await startedStop({ goalId: goal.id, stopKey: TEST_KEY });

    const block = foundRow(
      await db.query.studySessionBlocks.findFirst({
        where: { id: opening.kind === "session" ? (opening.blockId ?? "") : "" },
      }),
    );

    const payload = readBlockPayload(block);

    expect(block).toMatchObject({ kind: "practice", status: "active" });
    expect(payload.fullReview).toBe(true);
    expect(payload.skillIds.toSorted()).toStrictEqual(skills.map((skill) => skill.id).toSorted());
    expect(payload.itemIds.length).toBeGreaterThan(10);
    expect(stop.questions).toBe(payload.itemIds.length);
    expect(next.block.stops[0]?.questions).toBe(payload.itemIds.length);
  });

  it("asks the all-topic test about every topic before a second question on any, however many topics", async () => {
    setClock();
    const { goal, skills } = await examGoalFixture({ chapters: [9, 9, 9, 4], plus: false });
    const next = await readNext(goal.id);
    const { opening, stop } = await startedStop({ goalId: goal.id, stopKey: TEST_KEY });

    const block = foundRow(
      await db.query.studySessionBlocks.findFirst({
        where: { id: opening.kind === "session" ? (opening.blockId ?? "") : "" },
      }),
    );

    const payload = readBlockPayload(block);
    const items = await db.query.items.findMany({ where: { id: { in: [...payload.itemIds] } } });
    const skillOf = new Map(items.map((item) => [item.id, item.skillId]));
    const firstRound = payload.itemIds.slice(0, skills.length).map((id) => skillOf.get(id));

    expect(new Set(firstRound).size).toBe(skills.length);
    expect(stop.questions).toBe(payload.itemIds.length);
    expect(next.block.stops[0]).toMatchObject({ minutes: stop.minutes, questions: stop.questions });
  });

  it("stays due with nothing to ask until the learner skips it", async () => {
    setClock();
    const { goal, skills } = await examGoalFixture({ plus: false });
    const start = { goalId: goal.id, stopKey: TEST_KEY, timeZone: PATH_ZONE };

    await db
      .delete(tables.items)
      .where(matching.items({ skillId: { in: skills.map(({ id }) => id) } }));

    await startStop(start);

    await expect(startStop({ ...start, afterWriting: true })).resolves.toStrictEqual({
      status: "questionsNeeded",
    });

    await expect(readNext(goal.id)).resolves.toMatchObject({ nextKey: TEST_KEY });

    await skippedStop(start);

    await expect(readNext(goal.id)).resolves.toMatchObject({ block: { kind: "lessons" } });
  });
});
