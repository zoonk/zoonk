import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { signInStaffWithPasskey, withApproval } from "../_test-utils/staff-approval";
import {
  banUserForAdmin,
  changePlanForAdmin,
  revokeSessionsForAdmin,
  setAnalyticsDisabledForAdmin,
  unbanUserForAdmin,
} from "./user-account-writes";

function sessionFor(userId: string) {
  return prisma.session.create({
    data: { expiresAt: new Date("2099-01-01"), token: randomUUID(), userId },
  });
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
    ]);

    expect(results.map((result) => result.status)).toStrictEqual(
      Array.from({ length: 4 }, () => "approvalNeeded"),
    );

    await expect(
      prisma.user.findUniqueOrThrow({ where: { id: learner.id } }),
    ).resolves.toMatchObject({ analyticsDisabled: false, banned: false });

    await expect(prisma.session.count({ where: { userId: learner.id } })).resolves.toBe(1);

    await expect(prisma.subscription.count({ where: { referenceId: learner.id } })).resolves.toBe(
      0,
    );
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
      prisma.user.findUniqueOrThrow({ where: { id: learner.id } }),
    ).resolves.toMatchObject({ banReason: "Spam", banned: true });

    await expect(prisma.session.count({ where: { userId: learner.id } })).resolves.toBe(0);

    await expect(
      withApproval(key, (approval) => unbanUserForAdmin({ approval, userId: learner.id })),
    ).resolves.toStrictEqual({ status: "done" });

    await expect(
      prisma.user.findUniqueOrThrow({ where: { id: learner.id } }),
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

    await expect(prisma.session.count({ where: { userId: admin.id } })).resolves.toBe(1);
  });

  it("refuses a ban that would already be over, and leaves the person signed in", async () => {
    const learner = await userFixture();
    await sessionFor(learner.id);
    const { key } = await signInStaffWithPasskey();
    const expiresAt = new Date(Date.now() - 60_000);

    await expect(
      withApproval(key, (approval) =>
        banUserForAdmin({ approval, expiresAt, reason: null, userId: learner.id }),
      ),
    ).resolves.toStrictEqual({ status: "endPassed" });

    await expect(prisma.session.count({ where: { userId: learner.id } })).resolves.toBe(1);
  });

  it("signs a person out everywhere and turns their analytics off", async () => {
    const learner = await userFixture();
    await Promise.all([sessionFor(learner.id), sessionFor(learner.id)]);
    const { key } = await signInStaffWithPasskey();

    await expect(
      withApproval(key, (approval) => revokeSessionsForAdmin({ approval, userId: learner.id })),
    ).resolves.toStrictEqual({ status: "done" });

    await expect(prisma.session.count({ where: { userId: learner.id } })).resolves.toBe(0);

    await expect(
      withApproval(key, (approval) =>
        setAnalyticsDisabledForAdmin({ analyticsDisabled: true, approval, userId: learner.id }),
      ),
    ).resolves.toStrictEqual({ status: "done" });

    await expect(
      prisma.user.findUniqueOrThrow({ where: { id: learner.id } }),
    ).resolves.toMatchObject({ analyticsDisabled: true });
  });

  it("grants Plus and ends it, leaving the ended interval for history", async () => {
    const learner = await userFixture();
    const { key } = await signInStaffWithPasskey();

    const change = (plan: "free" | "plus") =>
      withApproval(key, (approval) => changePlanForAdmin({ approval, plan, userId: learner.id }));

    await expect(change("plus")).resolves.toStrictEqual({ status: "done" });

    await expect(
      prisma.subscription.findFirstOrThrow({ where: { referenceId: learner.id } }),
    ).resolves.toMatchObject({ plan: "plus", provider: "zoonk", status: "active" });

    await expect(change("free")).resolves.toStrictEqual({ status: "done" });

    await expect(
      prisma.subscription.findFirstOrThrow({ where: { referenceId: learner.id } }),
    ).resolves.toMatchObject({ status: "canceled" });
  });

  it("leaves a plan a store manages as it is", async () => {
    const learner = await userFixture();

    await prisma.subscription.create({
      data: { plan: "plus", provider: "stripe", referenceId: learner.id, status: "active" },
    });

    const { key } = await signInStaffWithPasskey();

    await expect(
      withApproval(key, (approval) =>
        changePlanForAdmin({ approval, plan: "free", userId: learner.id }),
      ),
    ).resolves.toStrictEqual({ status: "storeManaged" });

    await expect(
      prisma.subscription.findFirstOrThrow({ where: { referenceId: learner.id } }),
    ).resolves.toMatchObject({ provider: "stripe", status: "active" });
  });

  it("says when the person doesn't exist", async () => {
    const { key } = await signInStaffWithPasskey();
    const missingId = randomUUID();

    await expect(
      withApproval(key, (approval) => revokeSessionsForAdmin({ approval, userId: missingId })),
    ).resolves.toStrictEqual({ status: "notFound" });
  });
});
