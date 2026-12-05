import { appleAccountFixture } from "@zoonk/testing/fixtures/accounts";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { getCurrentUserHasAppleAccount } from "./get-current-user-has-apple-account";

describe(getCurrentUserHasAppleAccount, () => {
  it("returns true when the current user has an Apple account", async () => {
    const user = await userFixture();
    mockSession(user.id);

    await appleAccountFixture({ userId: user.id });

    await expect(getCurrentUserHasAppleAccount()).resolves.toBe(true);
  });
});
