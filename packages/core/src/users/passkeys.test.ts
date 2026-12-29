import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { passkeyFixture } from "../../../auth/src/passkeys/_test-utils/passkey-authenticator";
import { mockGuestSession, mockSession } from "../_test-utils/mock-session";
import { getPasskeys } from "./passkeys";

describe(getPasskeys, () => {
  it("lists a learner's own passkeys and none of anyone else's, and a guest's or a visitor's never", async () => {
    const [learner, other, guest] = await Promise.all([
      userFixture(),
      userFixture(),
      userFixture(),
    ]);

    await Promise.all([learner, other, guest].map(({ id }) => passkeyFixture(id)));
    mockSession(learner.id);

    await expect(getPasskeys()).resolves.toStrictEqual([
      { createdAt: expect.any(Date), id: expect.any(String), name: null },
    ]);

    mockGuestSession(guest.id);

    await expect(getPasskeys()).resolves.toBeNull();

    mockSession(null);

    await expect(getPasskeys()).resolves.toBeNull();
  });
});
