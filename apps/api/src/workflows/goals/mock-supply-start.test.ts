import { getMock } from "@zoonk/core/exams/mocks/get-mock";
import { startAnytimeMock } from "@zoonk/core/exams/mocks/start-anytime-mock";
import { followUpSchema } from "@zoonk/core/follow-ups/follow-up-contract";
import { type Filter, db, eq, foundRow, matching, sameAs, tables } from "@zoonk/db";
import { itemFixture } from "@zoonk/testing/fixtures/skills";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { scheduledMockSetup } from "../../../../../packages/core/src/exams/mocks/_test-utils/scheduled-mock";
import { startMock } from "../../../../../packages/core/src/exams/mocks/_test-utils/start-mock-block";
import { SESSION_NOW } from "../../../../../packages/core/src/sessions/_test-utils/session-goal";
import { getStreamedEvents } from "../_test-utils/parse-stream-events";
import { mockSupplyWorkflow } from "./mock-questions-workflow";
import { prepareSkillExamFormatItems } from "./steps/exam-format-items-step";

vi.mock("@zoonk/core/users/get-session", () => import("@/_test-utils/account-session"));

// Replace the providers with the requested number of bank items, leaving planning and starts real.
vi.mock("./steps/exam-format-items-step", () => ({ prepareSkillExamFormatItems: vi.fn() }));
vi.mock("./steps/item-set-step", () => ({ pickMockSetTargetsStep: async () => [] }));

async function writeRequestedPaper(goalId: string, userId: string) {
  const ask = foundRow(
    await db.query.followUps.findFirst({
      where: { key: goalId, kind: "prepareMockSupply", userId },
    }),
  );

  const work = followUpSchema.parse(ask);

  if (work.kind !== "prepareMockSupply") {
    throw new Error("Expected a supply request");
  }

  const request = { ...work.input, ask: { id: ask.id, revision: ask.revision } };
  const { examBlueprintId } = work.input;

  const writes = vi
    .mocked(prepareSkillExamFormatItems)
    .mockClear()
    .mockImplementation(async ({ count = 0, pick }) => {
      await Promise.all(
        Array.from({ length: count }, () =>
          itemFixture({ examBlueprintId, mockOnly: true, skillId: pick.skill.id }),
        ),
      );

      return count;
    });

  await mockSupplyWorkflow(request);

  expect(getStreamedEvents().at(-1)).toMatchObject({ status: "completed", step: "mockPaperReady" });

  await mockSupplyWorkflow(request);

  expect(getStreamedEvents().at(-1)).toMatchObject({ status: "completed", step: "mockPaperReady" });

  return writes.mock.calls.reduce((sum, [{ count }]) => sum + (count ?? 0), 0);
}

describe("mock supply", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(SESSION_NOW);
  });

  afterEach(() => vi.useRealTimers());

  it("fills only the questions still missing beside a running planned mock and starts the requested paper", async () => {
    const { blockId, goal, user } = await scheduledMockSetup();
    const goalId = goal.id;
    const examBlueprintId = goal.examBlueprintId;
    const input = { shape: { area: null, day: null, kind: "full" } } as const;
    const start = () => startAnytimeMock({ goalId, input });

    const where = {
      examBlueprintId: sameAs(examBlueprintId),
      mockOnly: true,
    } satisfies Filter<"items">;

    const items = await db.query.items.findMany({ where });

    await db
      .update(tables.items)
      .set({ retiredAt: SESSION_NOW })
      .where(
        matching.items({ ...where, id: { notIn: items.slice(0, 11).map((item) => item.id) } }),
      );

    await expect(startMock({ blockId, input: {} })).resolves.toMatchObject({ status: "ready" });
    await expect(start()).resolves.toMatchObject({ status: "preparing" });

    await expect(writeRequestedPaper(goalId, user.id)).resolves.toBe(7);

    const result = await start();

    expect(result.status).toBe("started");

    if (result.status !== "started") {
      throw new Error("Missing sitting");
    }

    await expect(getMock(result.id)).resolves.toMatchObject({
      mock: { current: { questions: expect.any(Array) }, questions: 9 },
      status: "ready",
    });

    await expect(
      db.$count(tables.mockItemUses, eq(tables.mockItemUses.userId, user.id)),
    ).resolves.toBe(18);
  });

  it("prepares unseen questions for a planned sitting even when practice admits repeats", async () => {
    const { blockId, goal, user } = await scheduledMockSetup();
    const goalId = goal.id;

    const where = {
      examBlueprintId: sameAs(goal.examBlueprintId),
      mockOnly: true,
    } satisfies Filter<"items">;

    const items = await db.query.items.findMany({ where });

    const past = await db
      .insert(tables.mockExams)
      .values(
        Array.from({ length: 10 }, () => ({
          conditions: { purpose: "practice" },
          goalId,
          sectionStartedAt: SESSION_NOW,
          startedAt: SESSION_NOW,
          status: "finished" as const,
          userId: user.id,
        })),
      )
      .returning();

    if (items.length > 0) {
      await db
        .insert(tables.mockItemUses)
        .values(
          items.map(({ id }) => ({
            itemId: id,
            mockExamId: past[0]!.id,
            section: 0,
            spentAt: SESSION_NOW,
            userId: user.id,
          })),
        );
    }

    await expect(startMock({ blockId, input: {} })).resolves.toMatchObject({ status: "preparing" });

    await expect(writeRequestedPaper(goalId, user.id)).resolves.toBe(9);
    await expect(startMock({ blockId, input: {} })).resolves.toMatchObject({ status: "ready" });

    await expect(getMock(blockId)).resolves.toMatchObject({
      mock: { questions: 9, reusedQuestions: 0 },
      status: "ready",
    });
  });
});
