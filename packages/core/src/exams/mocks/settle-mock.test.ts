import { gradeTypedAnswer } from "@zoonk/ai/tasks/grading/grade-typed-answer";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { afterEach, describe, expect, it, vi } from "vitest";
import { listFollowUps } from "../../follow-ups/follow-up-rows";
import { SESSION_NOW } from "../../sessions/_test-utils/session-goal";
import { finishStudyBlockFor } from "../../sessions/finish-study-block";
import { settleOwedSessionDay } from "../../sessions/settle-owed-session-day";
import { modelVerdict, sittingFixture, type, typedItem } from "./_test-utils/practice-sitting";
import { answerRight, scheduledMockSetup } from "./_test-utils/scheduled-mock";
import { settleHandedInMocks } from "./_test-utils/settle-handed-in";
import { startMock } from "./_test-utils/start-mock-block";
import { finishMock } from "./finish-mock";
import { getMock } from "./get-mock";
import { gradeMockTypedAnswer } from "./grade-mock-typed-answers";
import { settleMock } from "./settle-mock";
import { submitMockSection } from "./submit-mock-section";

vi.mock(import("../../sessions/finish-study-block"), async (importOriginal) => {
  const original = await importOriginal();
  return { ...original, finishStudyBlockFor: vi.fn(original.finishStudyBlockFor) };
});

async function findOwed(userId: string, kind: "catchUpMockReplan" | "settleSessionDay") {
  const owed = await listFollowUps(userId);
  return owed.find((followUp) => followUp.kind === kind);
}

async function viewMock(id: string) {
  const read = await getMock(id);

  if (read.status !== "ready") {
    throw new Error("The mock can't be read");
  }

  return read.mock;
}

describe(settleMock, () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.mocked(finishStudyBlockFor).mockClear();
  });

  it("keeps a half-settled mock's earnings hidden, then settles it with its mission and replan", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(SESSION_NOW);

    const { blockId, planItemId, user } = await scheduledMockSetup();

    const block = foundRow(await db.query.studySessionBlocks.findFirst({ where: { id: blockId } }));

    await db
      .update(tables.studySessions)
      .set({
        missions: {
          picks: [{ anchor: { blockKind: "checkpoint", planItemId }, kind: "mock", total: 1 }],
          version: 1,
        },
      })
      .where(eq(tables.studySessions.id, block.sessionId));

    await startMock({ blockId, input: {} });
    await answerRight({ blockId, count: 3 });
    await finishMock({ blockId, input: {} });

    const mock = foundRow(await db.query.mockExams.findFirst({ where: { blockId } }));
    const settle = () => settleMock({ mockId: mock.id, timeZone: "UTC", userId: user.id });

    // The run stops after its answers are saved and before the mock counts as finished.
    vi.mocked(finishStudyBlockFor).mockRejectedValueOnce(new Error("The worker stopped"));

    await expect(settle()).rejects.toThrow("The worker stopped");

    await expect(viewMock(blockId)).resolves.toMatchObject({
      reached: { level: null },
      result: { correct: 3, preparation: null },
      settling: true,
    });

    await expect(findOwed(user.id, "catchUpMockReplan")).resolves.toBeUndefined();

    // The day may settle on its own before the mock's settlement runs again.
    const day = await findOwed(user.id, "settleSessionDay");

    if (day?.kind === "settleSessionDay") {
      await settleOwedSessionDay({ ...day.input, userId: user.id });
    }

    await settle();

    await expect(viewMock(blockId)).resolves.toMatchObject({
      missionMoment: { completed: ["mock"] },
      settling: false,
      status: "finished",
    });

    await expect(findOwed(user.id, "catchUpMockReplan")).resolves.toBeDefined();
  });

  it("leaves an answer typed while an earlier section was graded to its own settlement", async () => {
    vi.mocked(gradeTypedAnswer).mockResolvedValue(modelVerdict(false));

    const [first, second] = await Promise.all([typedItem(), typedItem()]);

    const { mock, user } = await sittingFixture([
      { breakAfterMinutes: null, itemIds: [first], questions: 1 },
      { itemIds: [second], questions: 1 },
    ]);

    await type({ itemId: first, mockId: mock.id, text: "goed" });
    await submitMockSection({ blockId: mock.id, input: {}, section: 0 });
    await type({ itemId: second, mockId: mock.id, text: "goed" });
    await finishMock({ blockId: mock.id, input: {} });

    // The first section's run graded only its own answer.
    await gradeMockTypedAnswer({ itemId: first, mockId: mock.id, userId: user.id });
    await settleMock({ mockId: mock.id, timeZone: "UTC", userId: user.id });

    await expect(viewMock(mock.id)).resolves.toMatchObject({ result: null, status: "handedIn" });

    await settleHandedInMocks(user.id);

    await expect(viewMock(mock.id)).resolves.toMatchObject({
      result: { correct: 0, total: 2 },
      settling: false,
      status: "finished",
    });
  });

  it("numbers and compares a mock scored after a later one by when each was handed in", async () => {
    vi.mocked(gradeTypedAnswer).mockResolvedValue(modelVerdict(false));

    const { goal, user } = await scheduledMockSetup();
    const itemId = await typedItem();
    const owner = { goalId: goal.id, userId: user.id };

    const first = await sittingFixture([{ itemIds: [itemId], questions: 1 }], owner);
    await type({ itemId, mockId: first.mock.id, text: "goed" });
    await finishMock({ blockId: first.mock.id, input: {} });

    const second = await sittingFixture([{ itemIds: [itemId], questions: 1 }], owner);
    await type({ itemId, mockId: second.mock.id, text: "went" });

    await expect(finishMock({ blockId: second.mock.id, input: {} })).resolves.toMatchObject({
      mock: { number: 2, result: { correct: 1 } },
    });

    await settleHandedInMocks(user.id);

    await expect(viewMock(first.mock.id)).resolves.toMatchObject({
      number: 1,
      result: { previous: null },
    });
  });
});
