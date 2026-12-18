import { generateLessonForm } from "@zoonk/ai/tasks/variants/lesson-presentations";
import { prisma } from "@zoonk/db";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { playableLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it, vi } from "vitest";
import { getRun } from "workflow/api";
import { taskResult } from "../_test-utils/recorded-outputs";
import { startPresentation } from "./lesson-presentation-workflow";

vi.mock("@zoonk/ai/tasks/variants/lesson-presentations", async (original) => ({
  ...(await original<object>()),
  generateLessonForm: vi.fn(),
}));

describe("lesson views", () => {
  it("draws the requested view once when two requests for an older lesson arrive together", async () => {
    const text = "Move 2 m east and 5 m north.";

    const { lesson, steps } = await playableLessonFixture({
      steps: [{ content: { text }, kind: "explanation" }],
    });

    const { id: userId } = await userFixture();
    const { id: goalId } = await goalFixture({ userId });

    const { id: sayingId } = await prisma.learnerSaying.create({
      data: { goalId, source: "buddy", text: "Use tables", userId },
    });

    await prisma.goalLens.create({
      data: {
        entries: [{ facet: "form", sayingId, stance: "lead", value: "table" }],
        goalId,
        userId,
      },
    });

    const table = { headings: ["East", "North"], rows: [["2 m", "5 m"]] };

    vi.mocked(generateLessonForm).mockResolvedValue(
      taskResult({ basis: text, content: JSON.stringify(table) }),
    );

    const target = { goalId, key: "table", lessonId: lesson.id, stepId: steps[0]!.id, userId };
    const requests = await Promise.all([startPresentation(target), startPresentation(target)]);
    await Promise.all(requests.map((id) => getRun(id).returnValue));

    expect(generateLessonForm).toHaveBeenCalledOnce();

    await expect(
      prisma.stepPresentation.findMany({ where: { stepId: target.stepId } }),
    ).resolves.toMatchObject([{ content: { form: "table", table } }]);
  });
});
