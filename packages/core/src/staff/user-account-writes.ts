import "server-only";
import { issueEarnedCertificates } from "@zoonk/auth/certificate-issuance";
import { type PasskeyAssertion } from "@zoonk/auth/passkeys/passkey-approval-contract";
import { and, countRows, found, or, prisma } from "@zoonk/db";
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
  return isUuid(userId) && (await countRows(prisma.orm.public.User.where({ id: userId }))) > 0;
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

  const banned = await prisma.transaction(async (tx) => {
    const count = await tx.orm.public.User.where({ id: userId })
      .with((users) =>
        expiresAt ? users.where((row) => or(row.role.neq("admin"), row.role.isNull())) : users,
      )
      .updateAndCount({ banExpires: expiresAt, banReason: reason, banned: true });

    if (count === 1) {
      await tx.orm.public.Session.where({ userId }).deleteAndCount();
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

  const count = await prisma.orm.public.User.where((row) =>
    and(or(row.role.neq("admin"), row.role.isNull()), row.id.eq(userId)),
  ).updateAndCount({ banExpires: null, banReason: null, banned: false });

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

  await prisma.orm.public.Session.where({ userId }).deleteAndCount();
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

  const count = isUuid(userId)
    ? await prisma.orm.public.User.where({ id: userId }).updateAndCount({ analyticsDisabled })
    : 0;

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

  return prisma.transaction(async (tx) => {
    await lockLearner(tx, { userId });

    const subscriptions = await tx.orm.public.Subscription.where({ referenceId: userId }).all();
    const existing = findUserActiveSubscription(subscriptions);
    const changedAt = new Date();

    if (existing && existing.provider !== "zoonk") {
      return { status: "storeManaged" } as const;
    }

    if (plan === "free") {
      await tx.orm.public.Subscription.where((row) =>
        and(
          row.provider.eq("zoonk"),
          row.referenceId.eq(userId),
          row.status.in(["active", "trialing"]),
        ),
      ).updateAndCount({
        canceledAt: changedAt,
        endedAt: changedAt,
        periodEnd: changedAt,
        status: "canceled",
      });

      return { status: "done" } as const;
    }

    await (existing
      ? found(
          tx.orm.public.Subscription.where({ id: existing.id }).updateAll({
            plan,
            status: "active",
          }),
        )
      : tx.orm.public.Subscription.create({
          periodStart: changedAt,
          plan,
          provider: "zoonk",
          referenceId: userId,
          status: "active",
        }));

    await issueEarnedCertificates(tx, { now: changedAt, plus: "check", userId });

    if (!existing) {
      await owePlusMocks(tx, userId);
    }

    return { status: "done" } as const;
  });
}
