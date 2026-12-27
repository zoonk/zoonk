import "server-only";
import { type PasskeyAssertion } from "@zoonk/auth/passkeys/passkey-approval-contract";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { addIsoDays, getIsoDay, parseIsoDay, toIsoDay } from "@zoonk/utils/calendar-day";
import { isUuid } from "@zoonk/utils/uuid";
import { z } from "zod";
import { claimPlanDays } from "../../contracts/claim-plan-days";
import { toMoments } from "../../contracts/plan-days";
import { type StaffSessionRefusal } from "../../staff/_utils/staff-session";
import { approveStaffWrite } from "../../staff/staff-write-approval";
import { type StaffWriteHold } from "../../staff/staff-write-hold";
import { findSigner } from "./give-school-plan";

/** Longer than this is a plan, and somebody agrees on one. */
const MOST_DAYS = 180;

type Answer = StaffSessionRefusal | StaffWriteHold | { status: "done" | "invalid" | "notFound" };

/**
 * Gives a school more days to try, or its days back when they're over. What it had written still counts, and a plan
 * it has on those days, such as a card's, refuses them.
 */
export async function extendTrial({
  approval,
  contractId,
  lastDay,
  schoolId,
}: {
  approval?: PasskeyAssertion;
  contractId: string;
  lastDay: string;
  schoolId: string;
}): Promise<Answer> {
  const gate = await approveStaffWrite({
    approval,
    write: { contractId, kind: "extendTrial", lastDay, schoolId },
  });

  if (gate.status !== "ready") {
    return gate;
  }

  const family = await findSigner(schoolId);

  if (!family || !isUuid(contractId)) {
    return { status: "notFound" };
  }

  if (!z.iso.date().safeParse(lastDay).success) {
    return { status: "invalid" };
  }

  return db.transaction(async (tx) => {
    const { timeZone } = family;
    const today = getIsoDay({ now: new Date(), timeZone });

    const trial = await tx.query.organizationContracts.findFirst({
      columns: { endsOn: true, startsOn: true, subscriptionId: true },
      where: {
        id: contractId,
        organizationId: schoolId,
        price: { isNull: true },
        product: "schools",
        state: "agreed",
      },
    });

    if (!trial?.startsOn || !trial.endsOn || !trial.subscriptionId) {
      return { status: "notFound" };
    }

    const { subscriptionId } = trial;
    const before = toIsoDay(trial.endsOn);

    if (
      lastDay <= before ||
      lastDay < today ||
      lastDay > addIsoDays({ day: today, days: MOST_DAYS })
    ) {
      return { status: "invalid" };
    }

    const { endsAt, startsAt } = toMoments({
      endsOn: lastDay,
      startsOn: toIsoDay(trial.startsOn),
      timeZone,
    });

    const onThoseDays = await claimPlanDays({
      asked: { coveredIds: [], endsAt, referenceId: schoolId, startsAt },
      family,
      product: "schools",
      tx,
    });

    if (onThoseDays.some(({ id }) => id !== subscriptionId)) {
      return { status: "invalid" };
    }

    foundRow(
      await tx
        .update(tables.organizationContracts)
        .set({
          agreedEndsOn: null,
          endedAt: null,
          endedById: null,
          endedWhy: null,
          endsOn: parseIsoDay(lastDay),
          // Our team knows it's another school, so it has an amount of its own from here on.
          spendsFromId: null,
        })
        .where(eq(tables.organizationContracts.id, contractId))
        .returning({ id: tables.organizationContracts.id }),
    );

    foundRow(
      await tx
        .update(tables.subscriptions)
        .set({ canceledAt: null, periodEnd: endsAt })
        .where(eq(tables.subscriptions.id, subscriptionId))
        .returning({ id: tables.subscriptions.id }),
    );

    return { status: "done" };
  });
}
