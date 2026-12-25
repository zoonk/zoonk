import { beforeEach, describe, expect, it, vi } from "vitest";
import { withOneFreeConnection } from "../../_test-utils/one-free-connection";
import { SESSION_NOW } from "../../sessions/_test-utils/session-goal";
import { firstAnytimeShape, scheduledMockSetup } from "./_test-utils/scheduled-mock";
import { startAnytimeMock } from "./start-anytime-mock";

describe(startAnytimeMock, () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(SESSION_NOW);
  });

  it("starts a mock while other requests hold every database connection but one", async () => {
    const { goal } = await scheduledMockSetup();
    const shape = await firstAnytimeShape(goal.id);

    await expect(
      withOneFreeConnection(() => startAnytimeMock({ goalId: goal.id, input: { shape } })),
    ).resolves.toMatchObject({ status: "started" });
  });
});
