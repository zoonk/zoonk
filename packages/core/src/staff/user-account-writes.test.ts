import { randomUUID } from "node:crypto";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { subscriptionFixture } from "@zoonk/testing/fixtures/subscriptions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { signInStaffWithPasskey, withApproval } from "../_test-utils/staff-approval";
import { clearBirthYearForAdmin } from "./clear-birth-year";
import {
  banUserForAdmin,
  changePlanForAdmin,
  revokeSessionsForAdmin,
  setAnalyticsDisabledForAdmin,
  unbanUserForAdmin,
} from "./user-account-writes";

function sessionFor(userId: string) {
  return db
    .insert(tables.sessions)
    .values({ expiresAt: new Date("2099-01-01"), token: randomUUID(), userId })
    .returning()
    .then(foundRow);
}

async function givePlus(userId: string) {
  const { key } = await signInStaffWithPasskey();

  return withApproval(key, (approval) => changePlanForAdmin({ approval, plan: "plus", userId }));
}

describe("account writes in Admin", () => {
  it("changes nothing until staff approve the write with their passkey", async () => {
    const learner = await userFixture();
    await sessionFor(learner.id);
    await signInStaffWithPasskey();

    const results = await Promise.all([
      banUserForAdmin({ expiresAt: null, reason: null, userId: learner.id }),
      revokeSessionsForAdmin({ userId: learner.id }),
      setAnalyticsDisabledForAdmin({ analyticsDisabled: true, userId: learner.id }),
      changePlanForAdmin({ plan: "plus", userId: learner.id }),
      clearBirthYearForAdmin({ userId: learner.id }),
    ]);

    expect(results.map((result) => result.status)).toStrictEqual(
      Array.from({ length: 5 }, () => "approvalNeeded"),
    );

    await expect(
      db.query.users.findFirst({ where: { id: learner.id } }).then(foundRow),
    ).resolves.toMatchObject({ analyticsDisabled: false, banned: false });

    await expect(db.$count(tables.sessions, eq(tables.sessions.userId, learner.id))).resolves.toBe(
      1,
    );

    await expect(
      db.$count(tables.subscriptions, eq(tables.subscriptions.referenceId, learner.id)),
    ).resolves.toBe(0);
  });

  it("bans a learner and ends their sessions, then lets them back in", async () => {
    const learner = await userFixture();
    await sessionFor(learner.id);
    const { key } = await signInStaffWithPasskey();

    await expect(
      withApproval(key, (approval) =>
        banUserForAdmin({ approval, expiresAt: null, reason: "Spam", userId: learner.id }),
      ),
    ).resolves.toStrictEqual({ status: "done" });

    await expect(
      db.query.users.findFirst({ where: { id: learner.id } }).then(foundRow),
    ).resolves.toMatchObject({ banReason: "Spam", banned: true });

    await expect(db.$count(tables.sessions, eq(tables.sessions.userId, learner.id))).resolves.toBe(
      0,
    );

    await expect(
      withApproval(key, (approval) => unbanUserForAdmin({ approval, userId: learner.id })),
    ).resolves.toStrictEqual({ status: "done" });

    await expect(
      db.query.users.findFirst({ where: { id: learner.id } }).then(foundRow),
    ).resolves.toMatchObject({ banReason: null, banned: false });
  });

  it("refuses a ban that expires on an admin, and keeps their sessions", async () => {
    const admin = await userFixture({ role: "admin" });
    await sessionFor(admin.id);
    const { key } = await signInStaffWithPasskey();
    const expiresAt = new Date(Date.now() + 60_000);

    await expect(
      withApproval(key, (approval) =>
        banUserForAdmin({ approval, expiresAt, reason: null, userId: admin.id }),
      ),
    ).resolves.toStrictEqual({ status: "adminProtected" });

    await expect(db.$count(tables.sessions, eq(tables.sessions.userId, admin.id))).resolves.toBe(1);
  });

  it("clears a mistyped birth year, so its person is asked again", async () => {
    const learner = await userFixture();

    await db
      .insert(tables.profiles)
      .values({ adultOn: new Date("2099-01-01T00:00:00Z"), userId: learner.id });

    const { key } = await signInStaffWithPasskey();

    await expect(
      withApproval(key, (approval) => clearBirthYearForAdmin({ approval, userId: learner.id })),
    ).resolves.toStrictEqual({ status: "done" });

    await expect(
      db.query.profiles.findFirst({ columns: { adultOn: true }, where: { userId: learner.id } }),
    ).resolves.toStrictEqual({ adultOn: null });
  });

  it("signs a person out everywhere and turns their analytics off", async () => {
    const learner = await userFixture();
    await Promise.all([sessionFor(learner.id), sessionFor(learner.id)]);
    const { key } = await signInStaffWithPasskey();

    await expect(
      withApproval(key, (approval) => revokeSessionsForAdmin({ approval, userId: learner.id })),
    ).resolves.toStrictEqual({ status: "done" });

    await expect(db.$count(tables.sessions, eq(tables.sessions.userId, learner.id))).resolves.toBe(
      0,
    );

    await expect(
      withApproval(key, (approval) =>
        setAnalyticsDisabledForAdmin({ analyticsDisabled: true, approval, userId: learner.id }),
      ),
    ).resolves.toStrictEqual({ status: "done" });

    await expect(
      db.query.users.findFirst({ where: { id: learner.id } }).then(foundRow),
    ).resolves.toMatchObject({ analyticsDisabled: true });
  });

  it("grants Plus and ends it, leaving the ended interval for history", async () => {
    const learner = await userFixture();
    const { key } = await signInStaffWithPasskey();

    const change = (plan: "free" | "plus") =>
      withApproval(key, (approval) => changePlanForAdmin({ approval, plan, userId: learner.id }));

    await expect(change("plus")).resolves.toStrictEqual({ status: "done" });

    await expect(
      db.query.subscriptions.findFirst({ where: { referenceId: learner.id } }).then(foundRow),
    ).resolves.toMatchObject({ plan: "plus", provider: "zoonk", status: "active" });

    await expect(change("free")).resolves.toStrictEqual({ status: "done" });

    await expect(
      db.query.subscriptions.findFirst({ where: { referenceId: learner.id } }).then(foundRow),
    ).resolves.toMatchObject({ status: "canceled" });
  });

  it("leaves a plan a store manages as it is", async () => {
    const learner = await userFixture();

    await subscriptionFixture({ provider: "stripe", referenceId: learner.id });

    const { key } = await signInStaffWithPasskey();

    await expect(
      withApproval(key, (approval) =>
        changePlanForAdmin({ approval, plan: "free", userId: learner.id }),
      ),
    ).resolves.toStrictEqual({ status: "storeManaged" });

    await expect(
      db.query.subscriptions.findFirst({ where: { referenceId: learner.id } }).then(foundRow),
    ).resolves.toMatchObject({ provider: "stripe", status: "active" });
  });

  it("gives Plus to someone whose Apple period ended before its notice reached us", async () => {
    const learner = await userFixture();

    await subscriptionFixture({
      periodEnd: new Date(Date.now() - 60_000),
      provider: "apple",
      providerSubscriptionId: randomUUID(),
      referenceId: learner.id,
      userId: learner.id,
    });

    await expect(givePlus(learner.id)).resolves.toStrictEqual({ status: "done" });

    await expect(
      db.query.subscriptions.findFirst({ where: { provider: "zoonk", referenceId: learner.id } }),
    ).resolves.toMatchObject({ plan: "plus", status: "active" });
  });

  it("gives no second Plus while Stripe may still charge a failed renewal", async () => {
    const learner = await userFixture();

    await subscriptionFixture({ provider: "stripe", referenceId: learner.id, status: "past_due" });

    await expect(givePlus(learner.id)).resolves.toStrictEqual({ status: "storeManaged" });

    await expect(
      db.$count(tables.subscriptions, eq(tables.subscriptions.referenceId, learner.id)),
    ).resolves.toBe(1);
  });
});
