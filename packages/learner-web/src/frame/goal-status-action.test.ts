import { randomUUID } from "node:crypto";
import { auth } from "@zoonk/auth";
import { MAX_SAVED_GOAL_TITLE_LENGTH } from "@zoonk/core/goals/goal-input-limits";
import { recordFailureReports } from "@zoonk/utils/_test-utils/failure-reports";
import { headers } from "next/headers";
import { describe, expect, it, vi } from "vitest";
import { renameGoalAction, setGoalStatusAction } from "./goal-status-action";

async function signIn() {
  const { token } = await auth.api.signUpEmail({
    body: { email: `refused-${randomUUID()}@zoonk.test`, name: "Refused", password: "password-1" },
  });

  vi.mocked(headers).mockResolvedValue(new Headers({ authorization: `Bearer ${token}` }));
}

describe("a goal action refusing what its screen sent", () => {
  it("reports a name longer than saving takes once, keyed by its action, without the refusal", async () => {
    await signIn();
    const sent = recordFailureReports();
    const saved = await renameGoalAction(randomUUID(), "a".repeat(MAX_SAVED_GOAL_TITLE_LENGTH + 1));

    expect(saved).toBe(false);

    expect(sent).toStrictEqual([
      {
        error: undefined,
        key: "renameGoalAction",
        operation: "Refused what its screen sent",
        tags: { "refused.codes": "too_big" },
      },
    ]);
  });

  it("reports two refusing actions under two keys", async () => {
    await signIn();
    const sent = recordFailureReports();
    await renameGoalAction(randomUUID(), "");
    await setGoalStatusAction(randomUUID(), "unknown");

    expect(sent.map((report) => report.key)).toStrictEqual([
      "renameGoalAction",
      "setGoalStatusAction",
    ]);

    expect(new Set(sent.map((report) => report.operation)).size).toBe(1);
  });

  it("reports nothing a caller without a session sent, since our screens didn't send it", async () => {
    const sent = recordFailureReports();
    const saved = await renameGoalAction(randomUUID(), "");

    expect(saved).toBe(false);
    expect(sent).toStrictEqual([]);
  });
});
