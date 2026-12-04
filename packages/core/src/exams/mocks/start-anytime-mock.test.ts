import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { withOneFreeConnection } from "../../_test-utils/one-free-connection";
import { SESSION_NOW } from "../../sessions/_test-utils/session-goal";
import { scheduledMockSetup } from "./_test-utils/scheduled-mock";
import { getMockOptions } from "./get-mock-options";
import { startAnytimeMock } from "./start-anytime-mock";

describe(startAnytimeMock, () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(SESSION_NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("starts a mock while other requests hold every database connection but one", async () => {
    const { goal } = await scheduledMockSetup();
    const options = await getMockOptions({ goalId: goal.id });
    const option = options.status === "ready" ? options.view.options[0] : undefined;

    if (!option) {
      throw new Error("Expected a mock to take any time");
    }

    const shape = { area: option.area, day: option.day, kind: option.kind };

    await expect(
      withOneFreeConnection(() => startAnytimeMock({ goalId: goal.id, input: { shape } })),
    ).resolves.toMatchObject({ status: "started" });
  });
});
