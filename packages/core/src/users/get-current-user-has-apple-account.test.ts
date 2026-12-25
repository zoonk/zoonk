import { appleAccountFixture } from "@zoonk/testing/fixtures/accounts";
import { describe, expect, it } from "vitest";
import { signInLearner } from "../_test-utils/sign-in-learner";
import { getCurrentUserHasAppleAccount } from "./get-current-user-has-apple-account";

describe(getCurrentUserHasAppleAccount, () => {
  it("returns true when the current user has an Apple account", async () => {
    const user = await signInLearner();

    await appleAccountFixture({ userId: user.id });

    await expect(getCurrentUserHasAppleAccount()).resolves.toBe(true);
  });
});
