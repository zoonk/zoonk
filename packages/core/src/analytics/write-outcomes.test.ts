import { userFixture } from "@zoonk/testing/fixtures/users";
import { beforeEach, describe, expect, it } from "vitest";
import { runDeferredWork } from "../_test-utils/deferred-work";
import { mockSession } from "../_test-utils/mock-session";
import { analytics } from "../_test-utils/test-boundaries";
import { updateMemorySettings } from "../memory/update-memory-settings";
import { awardMilestones } from "../milestones/award-milestones";

async function learner() {
  const user = await userFixture();
  mockSession(user.id);
  return user;
}

describe("write outcome analytics", () => {
  beforeEach(() => {
    analytics.trackServerEvent.mockClear();
  });

  it("sends Memory Turned Off once for the transition", async () => {
    const user = await learner();
    const flush = runDeferredWork();
    await updateMemorySettings({ enabled: false });
    await updateMemorySettings({ enabled: false });
    await flush();

    expect(analytics.trackServerEvent).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ distinctId: user.id, name: "Memory Turned Off" }),
    );
  });

  it("sends newly earned milestones once with legacy kind names", async () => {
    const user = await learner();
    const flush = runDeferredWork();

    const award = {
      badges: [{ key: "analytics-test", kind: "buddyStage" as const }],
      brainPower: null,
      userId: user.id,
    };

    await awardMilestones(award);
    await awardMilestones(award);
    await flush();

    expect(analytics.trackServerEvent).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        distinctId: user.id,
        name: "Milestone Earned",
        properties: { key: "analytics-test", milestone: "buddy_stage" },
      }),
    );
  });
});
