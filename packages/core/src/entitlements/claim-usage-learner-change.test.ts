import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  LEARNER_LOCK,
  holdLearnerLock,
  waitForBlockedStatement,
} from "../_test-utils/learner-lock";
import { signInLearner } from "../_test-utils/sign-in-learner";
import { lockUsageForViewer } from "./_utils/usage-lock";
import { claimUsage } from "./claim-usage";

describe("usage claims under the learner's lock", () => {
  it("marks before the usage lock, so it waits behind a writer that marked first", async () => {
    const user = await signInLearner();

    const writer = holdLearnerLock({
      beforeCommit: (tx) => lockUsageForViewer({ transaction: tx, userId: user.id }),
      userId: user.id,
    });

    const pid = await writer.pid;
    const claim = claimUsage({ generated: true, kind: "mindMap", targetId: randomUUID() });

    try {
      await waitForBlockedStatement(pid, LEARNER_LOCK);
    } finally {
      writer.release();
    }

    const outcomes = await Promise.allSettled([writer.done, claim]);

    expect(outcomes.map((outcome) => outcome.status)).toStrictEqual(["fulfilled", "fulfilled"]);
    await expect(claim).resolves.toMatchObject({ status: "allowed" });
  });
});
