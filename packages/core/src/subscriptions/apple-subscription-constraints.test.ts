import { subscriptionFixture } from "@zoonk/testing/fixtures/subscriptions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";

describe("Apple subscription constraints", () => {
  it("rejects an Apple subscription without a provider chain ID", async () => {
    const user = await userFixture();

    await expect(
      subscriptionFixture({
        periodEnd: new Date(Date.now() + 86_400_000),
        provider: "apple",
        referenceId: user.id,
        userId: user.id,
      }),
    ).rejects.toThrow();
  });
});
