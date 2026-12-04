import "server-only";
import { issueEarnedCertificates } from "@zoonk/auth/certificate-issuance";
import { type PasskeyAssertion } from "@zoonk/auth/passkeys/passkey-approval-contract";
import { prisma } from "@zoonk/db";
import { lockLearner } from "@zoonk/db/learner-writes";
import { type SubscriptionPlanName } from "@zoonk/utils/subscription";
import { isUuid } from "@zoonk/utils/uuid";
import { findUserActiveSubscription } from "../subscriptions/find-user-active-subscription";
import { owePlusMocks } from "../subscriptions/owe-plus-mocks";
import { approveStaffWrite } from "./staff-write-approval";
import { type StaffWriteHold } from "./staff-write-hold";

export type UserAccountWriteResult =
  | StaffWriteHold
  | { status: "adminProtected" | "done" | "endPassed" | "forbidden" | "notFound" | "unauthorized" };

type Approved = { approval?: PasskeyAssertion; userId: string };

async function userExists(userId: string): Promise<boolean> {
  return isUuid(userId) && (await prisma.user.count({ where: { id: userId } })) > 0;
}

/**
 * Locks a person out and ends the sessions they hold, since Better Auth refuses a banned user
 * only new sessions. A ban that expires never applies to an admin: Better Auth lifts an expired
 * ban at the next sign-in, which would make them staff again.
 */
export async function banUserForAdmin({
  approval,
  expiresAt,
  reason,
  userId,
}: Approved & { expiresAt: Date | null; reason: string | null }): Promise<UserAccountWriteResult> {
  const gate = await approveStaffWrite({
    approval,
    write: { expiresAt: expiresAt?.toISOString() ?? null, kind: "banUser", reason, userId },
  });

  if (gate.status !== "ready") {
    return gate;
  }

  if (expiresAt && expiresAt <= new Date()) {
    return { status: "endPassed" };
  }

  if (!(await userExists(userId))) {
    return { status: "notFound" };
  }

  const banned = await prisma.$transaction(async (tx) => {
    const { count } = await tx.user.updateMany({
      data: { banExpires: expiresAt, banReason: reason, banned: true },
      where: expiresAt
        ? { OR: [{ role: { not: "admin" } }, { role: null }], id: userId }
        : { id: userId },
    });

    if (count === 1) {
      await tx.session.deleteMany({ where: { userId } });
    }

    return count === 1;
  });

  return { status: banned ? "done" : "adminProtected" };
}

/** Lets a banned learner sign in again; an admin's ban stays until it's lifted another way. */
export async function unbanUserForAdmin({
  approval,
  userId,
}: Approved): Promise<UserAccountWriteResult> {
  const gate = await approveStaffWrite({ approval, write: { kind: "unbanUser", userId } });

  if (gate.status !== "ready") {
    return gate;
  }

  if (!(await userExists(userId))) {
    return { status: "notFound" };
  }

  const { count } = await prisma.user.updateMany({
    data: { banExpires: null, banReason: null, banned: false },
    where: { OR: [{ role: { not: "admin" } }, { role: null }], id: userId },
  });

  return { status: count === 1 ? "done" : "adminProtected" };
}

/** Signs a person out everywhere. */
export async function revokeSessionsForAdmin({
  approval,
  userId,
}: Approved): Promise<UserAccountWriteResult> {
  const gate = await approveStaffWrite({ approval, write: { kind: "revokeSessions", userId } });

  if (gate.status !== "ready") {
    return gate;
  }

  if (!(await userExists(userId))) {
    return { status: "notFound" };
  }

  await prisma.session.deleteMany({ where: { userId } });
  return { status: "done" };
}

/** Turns product analytics off or back on for one person. */
export async function setAnalyticsDisabledForAdmin({
  analyticsDisabled,
  approval,
  userId,
}: Approved & { analyticsDisabled: boolean }): Promise<UserAccountWriteResult> {
  const gate = await approveStaffWrite({
    approval,
    write: { analyticsDisabled, kind: "setAnalyticsDisabled", userId },
  });

  if (gate.status !== "ready") {
    return gate;
  }

  const { count } = isUuid(userId)
    ? await prisma.user.updateMany({ data: { analyticsDisabled }, where: { id: userId } })
    : { count: 0 };

  return { status: count === 1 ? "done" : "notFound" };
}

/**
 * A move to Free ends the paid interval instead of deleting it: conversion analytics need the
 * history, and no active support-managed row is left to block a self-serve Stripe upgrade. The
 * learner locks before their subscription rows, as in every writer, so the plan is read and
 * changed under that lock.
 */
export async function changePlanForAdmin({
  approval,
  plan,
  userId,
}: Approved & { plan: SubscriptionPlanName }): Promise<
  UserAccountWriteResult | { status: "storeManaged" }
> {
  const gate = await approveStaffWrite({ approval, write: { kind: "changePlan", plan, userId } });

  if (gate.status !== "ready") {
    return gate;
  }

  if (!(await userExists(userId))) {
    return { status: "notFound" };
  }

  return prisma.$transaction(async (tx) => {
    await lockLearner(tx, { userId });

    const subscriptions = await tx.subscription.findMany({ where: { referenceId: userId } });
    const existing = findUserActiveSubscription(subscriptions);
    const changedAt = new Date();

    if (existing && existing.provider !== "zoonk") {
      return { status: "storeManaged" } as const;
    }

    if (plan === "free") {
      await tx.subscription.updateMany({
        data: {
          canceledAt: changedAt,
          endedAt: changedAt,
          periodEnd: changedAt,
          status: "canceled",
        },
        where: { provider: "zoonk", referenceId: userId, status: { in: ["active", "trialing"] } },
      });

      return { status: "done" } as const;
    }

    await (existing
      ? tx.subscription.update({ data: { plan, status: "active" }, where: { id: existing.id } })
      : tx.subscription.create({
          data: {
            periodStart: changedAt,
            plan,
            provider: "zoonk",
            referenceId: userId,
            status: "active",
          },
        }));

    await issueEarnedCertificates(tx, { now: changedAt, plus: "check", userId });

    if (!existing) {
      await owePlusMocks(tx, userId);
    }

    return { status: "done" } as const;
  });
}
