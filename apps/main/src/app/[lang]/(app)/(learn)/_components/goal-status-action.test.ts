import { randomUUID } from "node:crypto";
import { MAX_SAVED_GOAL_TITLE_LENGTH } from "@zoonk/core/goals/goal-input-limits";
import { type FailureReport, registerFailureReporter } from "@zoonk/utils/logger";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renameGoalAction, setGoalStatusAction } from "./goal-status-action";

describe("a goal action refusing what its screen sent", () => {
  const sent: FailureReport[] = [];

  beforeEach(() => {
    sent.length = 0;
    vi.stubEnv("NODE_ENV", "production");
    registerFailureReporter((report) => sent.push(report));
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    registerFailureReporter(() => null);
  });

  it("reports a name longer than saving takes once, keyed by its action", async () => {
    const saved = await renameGoalAction(randomUUID(), "a".repeat(MAX_SAVED_GOAL_TITLE_LENGTH + 1));

    expect(saved).toBe(false);

    expect(sent).toStrictEqual([
      expect.objectContaining({
        error: expect.any(Error),
        key: "renameGoalAction",
        operation: "Refused what its screen sent",
      }),
    ]);
  });

  it("reports two refusing actions under two keys", async () => {
    await renameGoalAction(randomUUID(), "");
    await setGoalStatusAction(randomUUID(), "unknown");

    expect(sent.map((report) => report.key)).toStrictEqual([
      "renameGoalAction",
      "setGoalStatusAction",
    ]);

    expect(new Set(sent.map((report) => report.operation)).size).toBe(1);
  });
});
