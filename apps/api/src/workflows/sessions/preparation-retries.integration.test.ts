import { requestClaimQuestionsFor } from "@zoonk/core/lookahead/claim-questions";
import { requestAheadQuestionsFor } from "@zoonk/core/stops/ahead-questions";
import { db, matching, tables } from "@zoonk/db";
import { describe, expect, it, vi } from "vitest";
import { start } from "workflow/api";
import { passedOverTopic } from "./_test-utils/passed-over-topic";
import { sessionPreparationWorkflow } from "./session-preparation-workflow";
import type * as ClaimQuestions from "@zoonk/core/lookahead/claim-questions";

vi.mock("@zoonk/ai/tasks/items/placement-items", async (original) => ({
  ...(await original<object>()),
  generatePlacementItems: vi.fn(),
}));

vi.mock("@zoonk/ai/tasks/lesson-laws/lesson-laws", async (original) => ({
  ...(await original<object>()),
  generateLessonLaws: async () => ({ data: { guidelines: [], laws: [] } }),
}));

vi.mock("@zoonk/core/lookahead/claim-questions", { spy: true });
vi.mock("@zoonk/core/stops/ahead-questions", { spy: true });

describe("session preparation", () => {
  it("recovers the questions after a lost claim response without charging the learner again", async () => {
    const { goal, nucleus, user } = await passedOverTopic();

    const real = await vi.importActual<typeof ClaimQuestions>(
      "@zoonk/core/lookahead/claim-questions",
    );

    vi.mocked(requestClaimQuestionsFor).mockImplementationOnce(async (input) => {
      await real.requestClaimQuestionsFor(input);
      throw new Error("Claim response lost");
    });

    vi.mocked(requestAheadQuestionsFor)
      .mockRejectedValueOnce(new Error("Fight unavailable"))
      .mockRejectedValueOnce(new Error("Fight unavailable"));

    const run = await start(sessionPreparationWorkflow, [
      { goalId: goal.id, lessonsAskedAt: null, userId: user.id },
    ]);

    await run.returnValue;

    expect(requestAheadQuestionsFor).toHaveBeenCalledTimes(3);
    expect(requestClaimQuestionsFor).toHaveBeenCalledTimes(2);

    await expect(
      db.$count(tables.usageRecords, matching.usageRecords({ kind: "assist", userId: user.id })),
    ).resolves.toBe(1);

    await expect(
      db.$count(tables.items, matching.items({ format: "order", skillId: nucleus.id })),
    ).resolves.toBe(3);
  });
});
