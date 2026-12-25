import "server-only";
import { type PasskeyAssertion } from "@zoonk/auth/passkeys/passkey-approval-contract";
import { type ContractProduct, db, eq, matching, tables } from "@zoonk/db";
import { getIsoDay } from "@zoonk/utils/calendar-day";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { isUuid } from "@zoonk/utils/uuid";
import { z } from "zod";
import { keepUploadedBlob } from "../library/sources/upload-blob";
import { type StaffSessionRefusal, getStaffSessionUser } from "../staff/_utils/staff-session";
import { approveStaffWrite } from "../staff/staff-write-approval";
import { type StaffWriteHold } from "../staff/staff-write-hold";
import { lockContract } from "./contract-payments";
import { contractFactsSchema, contractFileSchema } from "./contract-terms";
import { readAgreedPlans } from "./find-plans";
import { type PlanFamily } from "./plan-days";
import { settleContracts } from "./settle-contracts";
import { shortenContract, toDay } from "./shorten-contract";

type Changed = StaffSessionRefusal | { status: "done" | "invalid" | "notFound" };

/**
 * One that didn't start yet never does, and whatever it was going to take the place of goes on as it was agreed.
 * One that another already took the place of is over, so there's nothing to end.
 *
 * `goesOn` is for a product whose contracts run until our team ends them, which one past its last day still does.
 */
export async function endContract({
  approval,
  contractId,
  family,
  goesOn,
  lastDay,
  product,
  why,
}: {
  approval?: PasskeyAssertion;
  contractId: string;
  family: PlanFamily & { timeZone: string };
  goesOn?: boolean;
  lastDay: string;
  product: ContractProduct;
  why: string;
}): Promise<Changed | StaffWriteHold> {
  const { timeZone } = family;

  const gate = await approveStaffWrite({
    approval,
    write: { contractId, kind: "endContract", lastDay, timeZone, why },
  });

  if (gate.status !== "ready") {
    return gate;
  }

  const contract = isUuid(contractId)
    ? await db.query.organizationContracts.findFirst({
        columns: { subscriptionId: true },
        where: {
          id: contractId,
          organizationId: { in: [...family.memberIds] },
          product,
          state: "agreed",
        },
      })
    : null;

  if (!contract?.subscriptionId) {
    return { status: "notFound" };
  }

  const { subscriptionId } = contract;

  if (
    !why.trim() ||
    !z.iso.date().safeParse(lastDay).success ||
    lastDay < getIsoDay({ now: new Date(), timeZone })
  ) {
    return { status: "invalid" };
  }

  return db.transaction(async (tx) => {
    const now = new Date();
    // What began took the others' place for good, before this changes it.
    await settleContracts(tx, { family, now, product, timeZone });
    const { runs } = await readAgreedPlans({ db: tx, family, product });
    const run = runs.find(({ id }) => id === subscriptionId);

    if (!run || (run.endsAt !== null && run.endsAt <= now)) {
      return { status: "notFound" };
    }

    const isPastItsDays = run.plan.untilAt !== null && run.plan.untilAt <= now;

    // It stops when the next one starts, and a later day would give it that one's days.
    if (
      isPastItsDays &&
      run.endsAt &&
      toDay(lastDay) >= getDateInTimeZone({ date: run.endsAt, timeZone })
    ) {
      return { status: "invalid" };
    }

    const isShorter = await shortenContract({
      goesOn,
      lastDay,
      staffId: gate.userId,
      subscriptionId,
      timeZone,
      tx,
      why: why.trim(),
    });

    return { status: isShorter ? "done" : "invalid" };
  });
}

export async function changeContractFacts({
  contractId,
  sent,
}: {
  contractId: string;
  sent: unknown;
}): Promise<Changed> {
  const staff = await getStaffSessionUser();

  if (staff.status !== "ready") {
    return staff;
  }

  const parsed = contractFactsSchema.partial().safeParse(sent);

  if (!parsed.success || !isUuid(contractId)) {
    return { status: "invalid" };
  }

  if (parsed.data.fileUrl) {
    await keepUploadedBlob(parsed.data.fileUrl);
  }

  const count =
    (
      await db
        .update(tables.organizationContracts)
        .set(parsed.data)
        .where(eq(tables.organizationContracts.id, contractId))
    ).rowCount ?? 0;

  return { status: count === 1 ? "done" : "notFound" };
}

/**
 * `paidOn` null takes it back. It opens and closes nothing. One whose amount isn't known yet can't have come, and
 * once it's received it never changes: what its months still add goes on another payment.
 */
export async function recordContractPayment({
  paidOn,
  paymentId,
}: {
  paidOn: string | null;
  paymentId: string;
}): Promise<Changed> {
  const staff = await getStaffSessionUser();

  if (staff.status !== "ready") {
    return staff;
  }

  if (!isUuid(paymentId) || !z.iso.date().nullable().safeParse(paidOn).success) {
    return { status: "invalid" };
  }

  return db.transaction(async (tx) => {
    const payment = await tx.query.contractPayments.findFirst({
      columns: { contractId: true },
      where: { id: paymentId },
    });

    if (!payment) {
      return { status: "notFound" as const };
    }

    await lockContract(tx, payment.contractId);

    // Only from the other state, so a second tap keeps the first day and name.
    await tx
      .update(tables.contractPayments)
      .set({ paidOn: paidOn ? toDay(paidOn) : null, saidById: paidOn ? staff.userId : null })
      .where(
        matching.contractPayments({
          amount: { isNotNull: true },
          id: paymentId,
          paidOn: paidOn ? { isNull: true } : { isNotNull: true },
        }),
      );

    const now = await tx.query.contractPayments.findFirst({
      columns: { paidOn: true },
      where: { id: paymentId },
    });

    return { status: now && Boolean(now.paidOn) === Boolean(paidOn) ? "done" : "invalid" };
  });
}

export async function attachContractInvoice({
  paymentId,
  sent,
}: {
  paymentId: string;
  sent: unknown;
}): Promise<Changed> {
  const staff = await getStaffSessionUser();

  if (staff.status !== "ready") {
    return staff;
  }

  const parsed = contractFileSchema.safeParse(sent);

  if (!parsed.success || !parsed.data.fileUrl || !isUuid(paymentId)) {
    return { status: "invalid" };
  }

  await keepUploadedBlob(parsed.data.fileUrl);

  const count =
    (
      await db
        .update(tables.contractPayments)
        .set(parsed.data)
        .where(eq(tables.contractPayments.id, paymentId))
    ).rowCount ?? 0;

  return { status: count === 1 ? "done" : "notFound" };
}

export async function declineContract({
  contractId,
  why,
}: {
  contractId: string;
  why: string | null;
}): Promise<Changed> {
  const staff = await getStaffSessionUser();

  if (staff.status !== "ready") {
    return staff;
  }

  const declined = isUuid(contractId)
    ? await db
        .update(tables.organizationContracts)
        .set({ endedAt: new Date(), endedById: staff.userId, endedWhy: why, state: "declined" })
        .where(matching.organizationContracts({ id: contractId, state: "asked" }))
    : null;

  return { status: declined?.rowCount === 1 ? "done" : "notFound" };
}
