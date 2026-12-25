import { randomUUID } from "node:crypto";
import { type ItemSolution, solveItems } from "@zoonk/ai/tasks/items/solve-items";
import {
  type WrittenTestQuestion,
  writeTestQuestion,
} from "@zoonk/ai/tasks/schools/write-test-question";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { type TestSchool, makeTestSchool, ready } from "../_test-utils/test-school";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { changeTest } from "./draft-test";
import { seeTest } from "./see-test";
import { MOST_WRITTEN } from "./test-rules";
import { writeQuestionForTest } from "./write-question";

vi.mock("@zoonk/ai/tasks/items/solve-items", () => ({ solveItems: vi.fn() }));
vi.mock("@zoonk/ai/tasks/schools/write-test-question", () => ({ writeTestQuestion: vi.fn() }));

/** What a model answers when it does its job. */
const WRITTEN: WrittenTestQuestion = {
  options: [
    { isRight: false, mistake: "Adds the same number to both", text: "9 cups" },
    { isRight: true, mistake: null, text: "12 cups" },
    { isRight: false, mistake: "Swaps the two amounts", text: "3 cups" },
    { isRight: false, mistake: "Keeps one amount the same", text: "4 cups" },
  ],
  question:
    "A soup takes 2 cups of rice for 4 cups of water. How much water goes with 6 cups of rice?",
};

function answerWith({
  picks,
  written = WRITTEN,
}: {
  picks: number[];
  written?: WrittenTestQuestion;
}) {
  const solution: ItemSolution = { format: "multipleChoice", picks, work: "3 times 4 is 12." };
  vi.mocked(writeTestQuestion).mockResolvedValue({ data: written } as never);
  vi.mocked(solveItems).mockResolvedValue({ data: { solutions: [solution] } } as never);
}

describe(writeQuestionForTest, () => {
  let assignmentId: string;
  let school: TestSchool;

  beforeEach(async () => {
    vi.mocked(writeTestQuestion).mockReset();
    school = await makeTestSchool();
    assignmentId = await school.draft();
  });

  const write = () => writeQuestionForTest({ assignmentId, skillId: school.skillId });

  it("hands the teacher a question to take or leave, and only what they take goes in", async () => {
    answerWith({ picks: [1] });
    const question = await ready(write());

    expect(question).toMatchObject({ kind: "choice", right: 1, text: WRITTEN.question });

    // Written for this class's age, knowing what the test asks already, and nothing of the school.
    expect(writeTestQuestion).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        asked: ["Which one rolls?", "Which one rolls?", "Which one rolls?"],
        country: "US",
        stage: "youngTeens",
      }),
    );

    const before = await ready(askSchool(seeTest, { assignmentId }));

    expect(before.questions).toHaveLength(3);

    await ready(
      changeSchool(changeTest, {
        assignmentId,
        change: { kind: "own", question, skillId: school.skillId },
      }),
    );

    const after = await ready(askSchool(seeTest, { assignmentId }));

    expect(after.questions.at(-1)).toMatchObject({ itemId: null, skillId: school.skillId });
  });

  it("never shows one whose key a second look doesn't find, or with two right answers", async () => {
    answerWith({ picks: [3] });

    await expect(write()).resolves.toMatchObject({ reason: "notWritten", status: "refused" });

    answerWith({
      picks: [1],
      written: { ...WRITTEN, options: WRITTEN.options.map((one) => ({ ...one, isRight: true })) },
    });

    await expect(write()).resolves.toMatchObject({ reason: "notWritten", status: "refused" });
  });

  it("writes only so many for a test, however many presses come at once, and none with the tool off", async () => {
    answerWith({ picks: [1] });
    const presses = await Promise.all(Array.from({ length: MOST_WRITTEN + 3 }, () => write()));

    expect(presses.filter(({ status }) => status === "ready")).toHaveLength(MOST_WRITTEN);
    expect(writeTestQuestion).toHaveBeenCalledTimes(MOST_WRITTEN);

    const other = await school.draft();

    const { settings } = foundRow(
      await db.query.schools.findFirst({ where: { id: school.schoolId } }),
    );

    await db
      .update(tables.schools)
      .set({ settings: { ...(settings as object), aiTools: { plansAndTests: false } } })
      .where(eq(tables.schools.id, school.schoolId));

    await expect(
      writeQuestionForTest({ assignmentId: other, skillId: school.skillId }),
    ).resolves.toMatchObject({ reason: "aiOff", status: "refused" });

    await expect(
      writeQuestionForTest({ assignmentId: randomUUID(), skillId: school.skillId }),
    ).resolves.toMatchObject({ status: "notFound" });
  });
});
