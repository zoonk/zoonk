import "server-only";
import { type PasskeyAssertion } from "@zoonk/auth/passkeys/passkey-approval-contract";
import { type ContractProduct, db, eq, matching, tables } from "@zoonk/db";
import { getIsoDay, parseIsoDay } from "@zoonk/utils/calendar-day";
import { isUuid } from "@zoonk/utils/uuid";
import { z } from "zod";
import { keepUploadedBlob } from "../library/sources/upload-blob";
import { type StaffSessionRefusal, getStaffSessionUser } from "../staff/_utils/staff-session";
import { approveStaffWrite } from "../staff/staff-write-approval";
import { type StaffWriteHold } from "../staff/staff-write-hold";
import { type PlanFamily, lockPlanDays } from "./claim-plan-days";
import { contractFactsSchema, contractFileSchema } from "./contract-terms";
import { shortenContract } from "./shorten-contract";

type Changed = StaffSessionRefusal | { status: "done" | "invalid" | "notFound" };

/** Ends a plan on its last day or before. Today is the earliest, since what was used was used. */
export async function endContract({
  approval,
  contractId,
  family,
  lastDay,
  product,
  why,
}: {
  approval?: PasskeyAssertion;
  contractId: string;
  family: PlanFamily & { timeZone: string };
  lastDay: string;
  product: ContractProduct;
  why: string;
}): Promise<Changed | StaffWriteHold> {
  const { headId, memberIds, timeZone } = family;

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
        where: { id: contractId, organizationId: { in: [...memberIds] }, product, state: "agreed" },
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

  const isShorter = await db.transaction(async (tx) => {
    // The ones it gives their days back to can't be replaced by another meanwhile.
    await lockPlanDays(tx, { headId, product });

    return shortenContract({
      lastDay,
      staffId: gate.userId,
      subscriptionId,
      timeZone,
      tx,
      why: why.trim(),
    });
  });

  return { status: isShorter ? "done" : "invalid" };
}

/** Who to call, the order number, the signed file and our notes. None of them changes a plan. */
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
 * The day a payment came and who said so. `paidOn` null takes it back. It opens and closes nothing. One whose
 * amount isn't known yet can't have come.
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

  // Only from the other state, so a second tap keeps the first day and name.
  await db
    .update(tables.contractPayments)
    .set({ paidOn: paidOn ? parseIsoDay(paidOn) : null, saidById: paidOn ? staff.userId : null })
    .where(
      matching.contractPayments({
        amount: { isNotNull: true },
        id: paymentId,
        paidOn: paidOn ? { isNull: true } : { isNotNull: true },
      }),
    );

  const payment = await db.query.contractPayments.findFirst({
    columns: { paidOn: true },
    where: { id: paymentId },
  });

  if (!payment) {
    return { status: "notFound" };
  }

  return { status: Boolean(payment.paidOn) === Boolean(paidOn) ? "done" : "invalid" };
}

/** The invoice for one payment, which the customer can take. */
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

/** They asked to talk and it won't happen. Asking again makes a new request. */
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

  if (!isUuid(contractId)) {
    return { status: "notFound" };
  }

  const { rowCount } = await db
    .update(tables.organizationContracts)
    .set({ endedAt: new Date(), endedById: staff.userId, endedWhy: why, state: "declined" })
    .where(matching.organizationContracts({ id: contractId, state: "asked" }));

  return { status: rowCount === 1 ? "done" : "notFound" };
}
