import { generatePlacementItems } from "@zoonk/ai/tasks/items/placement-items";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it, vi } from "vitest";
import { FatalError } from "workflow";
import { getRun, start } from "workflow/api";
import { WorkflowRunFailedError } from "workflow/errors";
import { isStreamedRunFailureError } from "../_shared/streamed-run-failure";
import { testOutQuestionsWorkflow } from "./test-out-questions-workflow";

vi.mock("@zoonk/ai/tasks/items/placement-items", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  generatePlacementItems: vi.fn(),
}));

describe(testOutQuestionsWorkflow, () => {
  it("ends failed when no question could be written, so its status says so after its events expire", async () => {
    const user = await userFixture();

    const [goal, skill] = await Promise.all([
      goalFixture({ userId: user.id }),
      skillFixture({ name: `Rectangle area ${crypto.randomUUID().slice(0, 8)}` }),
    ]);

    // Fatal, so the steps don't spend the test's time on retries.
    vi.mocked(generatePlacementItems).mockRejectedValue(new FatalError("Provider unavailable"));

    const run = await start(testOutQuestionsWorkflow, [
      { chapterId: "chapter-id", goalId: goal.id, skillIds: [skill.id] },
    ]);

    const failure = await run.returnValue.then(
      () => null,
      (error: unknown) => error,
    );

    expect(WorkflowRunFailedError.is(failure)).toBe(true);
    expect(isStreamedRunFailureError((failure as WorkflowRunFailedError).cause)).toBe(true);
    await expect(getRun(run.runId).status).resolves.toBe("failed");
  });
});
