import "server-only";
import { type PasskeyAssertion } from "@zoonk/auth/passkeys/passkey-approval-contract";
import { db } from "@zoonk/db";
import { addDays, parseIsoDay } from "@zoonk/utils/calendar-day";
import { getDateInTimeZone, getStartOfLocalDay } from "@zoonk/utils/time-zone";
import { isUuid } from "@zoonk/utils/uuid";
import { z } from "zod";
import { getStart } from "../../contracts/contract";
import { readContracts } from "../../contracts/read-contracts";
import { lengthenTrial } from "../../contracts/trials";
import { type StaffSessionRefusal } from "../../staff/_utils/staff-session";
import { approveStaffWrite } from "../../staff/staff-write-approval";
import { type StaffWriteHold } from "../../staff/staff-write-hold";
import { claimPlanDays } from "../plans/find-plans";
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
    const now = new Date();
    const today = getDateInTimeZone({ date: now, timeZone });

    const contracts = await readContracts({
      db: tx,
      now,
      organizationIds: [schoolId],
      product: "schools",
    });

    const trial = contracts.find(
      ({ id, price, state }) => id === contractId && price === null && state === "agreed",
    );

    const startsAt = trial && getStart(trial);

    if (!startsAt || !trial.stopsOn) {
      return { status: "notFound" };
    }

    const endsOn = parseIsoDay(lastDay);

    if (endsOn <= trial.stopsOn || endsOn < today || endsOn > addDays(today, MOST_DAYS)) {
      return { status: "invalid" };
    }

    const onThoseDays = await claimPlanDays({
      asked: {
        endsAt: getStartOfLocalDay({ localDate: addDays(endsOn, 1), timeZone }),
        schoolId,
        startsAt,
      },
      family,
      now,
      tx,
    });

    if (onThoseDays.some(({ id }) => id !== trial.subscriptionId)) {
      return { status: "invalid" };
    }

    // Our team knows it's another school, so it has an amount of its own from here on.
    await lengthenTrial(tx, { contractId, endsOn });
    return { status: "done" };
  });
}
