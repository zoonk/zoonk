import { db, foundRow, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
// oxlint-disable-next-line eslint/no-restricted-imports -- Spying on `io` takes the whole module; `refresh` isn't used.
import * as nextCache from "next/cache";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getEntitlementViewer } from "../entitlements/_utils/entitlement-viewer";
import { getSession } from "../users/get-session";
import { getActiveSubscription } from "./subscription";

/** What a write asks before it lets somebody in. */
async function hasPlus(): Promise<boolean> {
  const viewer = await getEntitlementViewer();
  return viewer?.tier === "plus";
}

async function authenticateFixtureUser() {
  const user = await userFixture();
  vi.mocked(getSession, { partial: true }).mockResolvedValue({ user });

  return user;
}

describe(getActiveSubscription, () => {
  beforeEach(() => {
    vi.mocked(getSession).mockResolvedValue(null);
  });

  it("returns null for a guest", async () => {
    await expect(getActiveSubscription()).resolves.toBeNull();
  });

  it("returns the current learner's active subscription", async () => {
    const user = await authenticateFixtureUser();

    const subscription = foundRow(
      await db
        .insert(tables.subscriptions)
        .values({ plan: "plus", provider: "zoonk", referenceId: user.id, status: "active" })
        .returning(),
    );

    await expect(getActiveSubscription()).resolves.toMatchObject({
      id: subscription.id,
      plan: "plus",
      provider: "zoonk",
      referenceId: user.id,
      status: "active",
    });
  });

  it("accepts trialing subscriptions and ignores inactive subscriptions", async () => {
    const user = await authenticateFixtureUser();

    await Promise.all([
      db
        .insert(tables.subscriptions)
        .values({ plan: "plus", provider: "zoonk", referenceId: user.id, status: "canceled" }),
      db
        .insert(tables.subscriptions)
        .values({ plan: "plus", provider: "zoonk", referenceId: user.id, status: "trialing" }),
    ]);

    await expect(getActiveSubscription()).resolves.toMatchObject({
      referenceId: user.id,
      status: "trialing",
    });

    await expect(hasPlus()).resolves.toBe(true);
  });

  it("does not grant access after an Apple entitlement period expires", async () => {
    const user = await authenticateFixtureUser();

    await db
      .insert(tables.subscriptions)
      .values({
        periodEnd: new Date(Date.now() - 60_000),
        plan: "plus",
        provider: "apple",
        providerSubscriptionId: `expired-apple-${user.id}`,
        referenceId: user.id,
        status: "active",
        userId: user.id,
      });

    await expect(getActiveSubscription()).resolves.toBeNull();
    await expect(hasPlus()).resolves.toBe(false);
  });

  it("checks Apple expiry at the request's instant, after an IO suspension", async () => {
    const user = await authenticateFixtureUser();
    const beforeRequest = new Date("2026-10-13T12:00:00Z");

    await db
      .insert(tables.subscriptions)
      .values({
        periodEnd: new Date("2026-10-13T12:01:00Z"),
        plan: "plus",
        provider: "apple",
        providerSubscriptionId: `request-apple-${user.id}`,
        referenceId: user.id,
        status: "active",
        userId: user.id,
      });

    const entered = Promise.withResolvers<null>();
    const request = Promise.withResolvers<null>();

    const boundary = vi.spyOn(nextCache, "io").mockImplementationOnce(async () => {
      entered.resolve(null);
      await request.promise;
    });

    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(beforeRequest);

    try {
      const access = hasPlus();
      await Promise.race([entered.promise, access]);

      vi.setSystemTime(new Date("2026-10-13T12:02:00Z"));
      request.resolve(null);

      await expect(access).resolves.toBe(false);
    } finally {
      request.resolve(null);
      boundary.mockRestore();
      vi.useRealTimers();
    }
  });

  it("never returns another learner's subscription", async () => {
    const [user, otherUser] = await Promise.all([userFixture(), userFixture()]);
    vi.mocked(getSession, { partial: true }).mockResolvedValue({ user });

    await db
      .insert(tables.subscriptions)
      .values({ plan: "plus", provider: "zoonk", referenceId: otherUser.id, status: "active" });

    await expect(getActiveSubscription()).resolves.toBeNull();
    await expect(hasPlus()).resolves.toBe(false);
  });

  it("propagates subscription lookup failures", async () => {
    await authenticateFixtureUser();

    vi.spyOn(db.query.subscriptions, "findFirst").mockRejectedValueOnce(
      new Error("Subscription lookup failed"),
    );

    await expect(getActiveSubscription()).rejects.toThrow("Subscription lookup failed");
  });
});
