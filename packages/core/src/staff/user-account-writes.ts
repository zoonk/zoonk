import "server-only";
import { getActiveSubscriptionQuery, getUnpaidQuery } from "@zoonk/auth/active-subscription";
import { issueEarnedCertificates } from "@zoonk/auth/certificate-issuance";
import { type PasskeyAssertion } from "@zoonk/auth/passkeys/passkey-approval-contract";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { lockLearner } from "@zoonk/db/learner-writes";
import { type SubscriptionPlanName } from "@zoonk/utils/subscription";
import { isUuid } from "@zoonk/utils/uuid";
import { expirePage, owePageNoticeIfPublic } from "../people/publish/page-notice";
import { owePlusEnd, owePlusStart } from "../subscriptions/owe-plus-change";
import { approveStaffWrite } from "./staff-write-approval";
import { type StaffWriteHold } from "./staff-write-hold";

export type UserAccountWriteResult =
  | StaffWriteHold
  | { status: "adminProtected" | "done" | "endPassed" | "forbidden" | "notFound" | "unauthorized" };

type Approved = { approval?: PasskeyAssertion; userId: string };

async function userExists(userId: string): Promise<boolean> {
  return isUuid(userId) && (await db.$count(tables.users, eq(tables.users.id, userId))) > 0;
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

  const banned = await db.transaction(async (tx) => {
    const count =
      (
        await tx
          .update(tables.users)
          .set({ banExpires: expiresAt, banReason: reason, banned: true })
          .where(
            matching.users(
              expiresAt
                ? { OR: [{ role: { ne: "admin" } }, { role: { isNull: true } }], id: userId }
                : { id: userId },
            ),
          )
      ).rowCount ?? 0;

    if (count === 1) {
      await tx.delete(tables.sessions).where(eq(tables.sessions.userId, userId));
      await owePageNoticeIfPublic(tx, { userId });
    }

    return count === 1;
  });

  if (banned) {
    await expirePage({ userId });
  }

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

  const unbanned = await db.transaction(async (tx) => {
    const { rowCount } = await tx
      .update(tables.users)
      .set({ banExpires: null, banReason: null, banned: false })
      .where(
        matching.users({ OR: [{ role: { ne: "admin" } }, { role: { isNull: true } }], id: userId }),
      );

    if (rowCount !== 1) {
      return false;
    }

    await owePageNoticeIfPublic(tx, { userId });
    return true;
  });

  if (!unbanned) {
    return { status: "adminProtected" };
  }

  await expirePage({ userId });
  return { status: "done" };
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

  await db.delete(tables.sessions).where(eq(tables.sessions.userId, userId));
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

  const saved =
    isUuid(userId) &&
    (await db.update(tables.users).set({ analyticsDisabled }).where(eq(tables.users.id, userId)));

  return { status: saved && saved.rowCount === 1 ? "done" : "notFound" };
}

/**
 * A store's subscription changes in the store, one whose payment failed included, since the store
 * may still collect it. A move to Free ends the paid interval instead of deleting it: conversion
 * analytics need the history, and no active support-managed row is left to block a self-serve
 * Stripe upgrade. The learner locks before their subscription rows, as in every writer, so the plan
 * is read and changed under that lock.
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

  return db.transaction(async (tx) => {
    await lockLearner(tx, { userId });

    const changedAt = new Date();

    const existing = await tx.query.subscriptions.findFirst(
      getActiveSubscriptionQuery({ now: changedAt, userId }),
    );

    const billed = existing ?? (await tx.query.subscriptions.findFirst(getUnpaidQuery(userId)));

    if (billed && billed.provider !== "zoonk") {
      return { status: "storeManaged" } as const;
    }

    if (plan === "free") {
      await tx
        .update(tables.subscriptions)
        .set({
          canceledAt: changedAt,
          endedAt: changedAt,
          periodEnd: changedAt,
          status: "canceled",
        })
        .where(
          matching.subscriptions({
            provider: "zoonk",
            referenceId: userId,
            status: { in: ["active", "trialing"] },
          }),
        );

      await owePlusEnd(tx, userId);
      return { status: "done" } as const;
    }

    await (existing
      ? tx
          .update(tables.subscriptions)
          .set({ plan, status: "active" })
          .where(eq(tables.subscriptions.id, existing.id))
          .returning()
          .then(foundRow)
      : tx
          .insert(tables.subscriptions)
          .values({
            periodStart: changedAt,
            plan,
            provider: "zoonk",
            referenceId: userId,
            status: "active",
          })
          .returning()
          .then(foundRow));

    await issueEarnedCertificates(tx, { now: changedAt, plus: "check", userId });

    if (!existing) {
      await owePlusStart(tx, userId);
    }

    return { status: "done" } as const;
  });
}
