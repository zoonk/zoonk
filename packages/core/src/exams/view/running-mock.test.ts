import { db, eq, foundRow, tables } from "@zoonk/db";
import { MS_PER_DAY, MS_PER_MINUTE } from "@zoonk/utils/date";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SESSION_NOW } from "../../sessions/_test-utils/session-goal";
import { answerRight, scheduledMockSetup, startAnytime } from "../mocks/_test-utils/scheduled-mock";
import { startMock } from "../mocks/_test-utils/start-mock-block";
import { mockConditionsSchema } from "../mocks/mock-contract";
import { getExamView } from "./get-exam-view";

async function examOf(goalId: string) {
  const result = await getExamView({ goalId });

  if (result.status !== "ready") {
    throw new Error(`Expected the exam, got ${result.status}`);
  }

  return result.exam;
}

describe("the exam's running mock", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(SESSION_NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("is the plan's weekly mock once started, with what's answered and its clock, listed once", async () => {
    const { blockId, goal } = await scheduledMockSetup();

    await expect(examOf(goal.id)).resolves.toMatchObject({ runningMocks: [] });

    await startMock({ blockId, input: {} });
    const running = await answerRight({ blockId, count: 2 });
    const exam = await examOf(goal.id);

    expect(exam.runningMocks).toStrictEqual([
      {
        answered: 2,
        deadline: running.current?.deadline,
        id: blockId,
        number: 1,
        purpose: "planned",
        questions: running.current?.questions.length,
        shape: { area: null, day: null, kind: "full" },
      },
    ]);
  });

  it("is a mock taken any time, by its own id and what it sits", async () => {
    const { goal } = await scheduledMockSetup();
    const { id, shape } = await startAnytime(goal.id);
    await answerRight({ blockId: id, count: 1 });

    await expect(examOf(goal.id)).resolves.toMatchObject({
      runningMocks: [{ answered: 1, id, number: 1, purpose: "practice", shape }],
    });
  });

  it("lists the one the page's main action continues first, then the planned one beside it", async () => {
    const { blockId, goal } = await scheduledMockSetup();
    const { id } = await startAnytime(goal.id);

    vi.setSystemTime(new Date(SESSION_NOW.getTime() + MS_PER_MINUTE));

    await expect(startMock({ blockId, input: {} })).resolves.toStrictEqual({ status: "ready" });

    await expect(examOf(goal.id)).resolves.toMatchObject({
      runningMocks: [
        { id, purpose: "practice" },
        { id: blockId, purpose: "planned" },
      ],
    });
  });

  it("has no clock left once every section is handed in and it waits to be graded", async () => {
    const { goal } = await scheduledMockSetup();
    const { id } = await startAnytime(goal.id);
    const mock = foundRow(await db.query.mockExams.findFirst({ where: { id } }));
    const { sections } = mockConditionsSchema.parse(mock.conditions);

    await db
      .update(tables.mockExams)
      .set({ sectionIndex: sections.length })
      .where(eq(tables.mockExams.id, id));

    await expect(examOf(goal.id)).resolves.toMatchObject({
      runningMocks: [{ deadline: null, id }],
    });
  });

  it("isn't one whose time ran out while the learner was away", async () => {
    const { goal } = await scheduledMockSetup();
    const { id } = await startAnytime(goal.id);
    await answerRight({ blockId: id, count: 1 });

    vi.setSystemTime(new Date(SESSION_NOW.getTime() + 3 * MS_PER_DAY));

    await expect(examOf(goal.id)).resolves.toMatchObject({ runningMocks: [] });
  });
});
