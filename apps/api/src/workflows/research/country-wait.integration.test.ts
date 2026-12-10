import { waitForSleep } from "@workflow/vitest";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_MINUTE } from "@zoonk/utils/date";
import { describe, expect, it, vi } from "vitest";
import { getRun, start } from "workflow/api";
import { readClientRunStatus, stopStalledRun } from "../_shared/run-activity";
import { researchWorkflow } from "./research-workflow";

async function goalAwaitingCountry() {
  const user = await userFixture();

  return goalFixture({
    details: { answered: [], countryDependent: true, examName: "Civil service exam" },
    kind: "exam",
    planRevealedAt: null,
    userId: user.id,
  });
}

async function readAfter<T>(minutes: number, read: () => Promise<T>): Promise<T> {
  const later = Date.now() + minutes * MS_PER_MINUTE;
  const now = vi.spyOn(Date, "now").mockReturnValue(later);

  try {
    return await read();
  } finally {
    now.mockRestore();
  }
}

describe("research waiting for the exam's country", () => {
  it("[1] stays running while the learner takes their time to answer", async () => {
    const goal = await goalAwaitingCountry();
    const run = await start(researchWorkflow, [{ goalId: goal.id }]);

    try {
      await waitForSleep(run);

      await expect(readAfter(31, () => readClientRunStatus(run.runId))).resolves.toBe("running");

      await expect(readAfter(31, () => stopStalledRun(run.runId))).resolves.toMatchObject({
        stalled: false,
      });

      await expect(getRun(run.runId).status).resolves.toBe("running");
    } finally {
      await getRun(run.runId).cancel();
    }
  });

  it("[1] ends when no answer comes, so the answer's own ask starts the research", async () => {
    const goal = await goalAwaitingCountry();
    const run = await start(researchWorkflow, [{ goalId: goal.id }]);

    const sleepId = await waitForSleep(run);
    await getRun(run.runId).wakeUp({ correlationIds: [sleepId] });

    await expect(run.returnValue).resolves.toStrictEqual({ status: "missing" });
  });
});
