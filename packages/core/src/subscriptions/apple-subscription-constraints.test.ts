import { db, foundRow, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";

describe("Apple subscription constraints", () => {
  it("rejects an Apple subscription without a provider chain ID", async () => {
    const user = await userFixture();

    await expect(
      db
        .insert(tables.subscriptions)
        .values({
          periodEnd: new Date(Date.now() + 86_400_000),
          plan: "plus",
          provider: "apple",
          referenceId: user.id,
          status: "active",
          userId: user.id,
        })
        .returning()
        .then(foundRow),
    ).rejects.toThrow();
  });
});
