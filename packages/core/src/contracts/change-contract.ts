import "server-only";
import { type PasskeyAssertion } from "@zoonk/auth/passkeys/passkey-approval-contract";
import { type ContractProduct, db, eq, matching, tables } from "@zoonk/db";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { isUuid } from "@zoonk/utils/uuid";
import { z } from "zod";
import { lockBill } from "../brands/billing/_utils/lock-bill";
import { keepUploadedBlob } from "../library/sources/upload-blob";
import { type StaffSessionRefusal, getStaffSessionUser } from "../staff/_utils/staff-session";
import { approveStaffWrite } from "../staff/staff-write-approval";
import { type StaffWriteHold } from "../staff/staff-write-hold";
import { type Contract, isAhead } from "./contract";
import { contractFactsSchema, contractFileSchema } from "./contract-terms";
import { lockPlanDays } from "./held-plans";
import { type PlanFamily } from "./plan-changes";
import { readContracts } from "./read-contracts";

type Changed = StaffSessionRefusal | { status: "done" | "invalid" | "notFound" };

/** The last days our team can choose: today, since what was used was used, until where it stops anyway. */
function mayEndOn({ endedOn, endsOn, stopsOn }: Contract, day: Date, today: Date): boolean {
  if (day < today || (endedOn && day >= endedOn) || (stopsOn && day > stopsOn)) {
    return false;
  }

  // One that went on past the last day that was agreed can end any day.
  return endsOn === null || endsOn < today || day <= endsOn;
}

/**
 * One that didn't start yet is taken back, and whatever it was going to take the place of goes on as it was
 * agreed. One that's over has nothing to end.
 */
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

  if (!why.trim() || !z.iso.date().safeParse(lastDay).success) {
    return { status: "invalid" };
  }

  return db.transaction(async (tx) => {
    // No month closes and no other contract comes in while this one's days change.
    await lockBill(tx, headId);
    await lockPlanDays(tx, { headId, product });
    const now = new Date();
    const contracts = await readContracts({ db: tx, now, organizationIds: memberIds, product });
    const contract = contracts.find(({ id }) => id === contractId);

    if (!contract || !isAhead(contract)) {
      return { status: "notFound" };
    }

    const isTakenBack = contract.stage === "upcoming";
    const endedOn = new Date(lastDay);

    if (!isTakenBack && !mayEndOn(contract, endedOn, getDateInTimeZone({ date: now, timeZone }))) {
      return { status: "invalid" };
    }

    await tx
      .update(tables.organizationContracts)
      .set({
        endedAt: now,
        endedById: gate.userId,
        endedWhy: why.trim(),
        ...(isTakenBack ? { state: "takenBack" } : { endedOn }),
      })
      .where(eq(tables.organizationContracts.id, contractId));

    return { status: "done" };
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
 * `paidOn` null takes it back. It opens and closes nothing. Only what's asked for can have come: never what's
 * still being counted, nor an installment another contract leaves out.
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

  const found = await db.query.contractPayments.findFirst({
    columns: {},
    where: { id: paymentId },
    with: { contract: { columns: { organizationId: true, product: true } } },
  });

  const organizationId = found?.contract?.organizationId;

  if (!found?.contract || !organizationId) {
    return { status: "notFound" };
  }

  const { product } = found.contract;

  return db.transaction(async (tx) => {
    await lockBill(tx, organizationId);

    const contracts = await readContracts({
      db: tx,
      now: new Date(),
      organizationIds: [organizationId],
      product,
    });

    const payment = contracts
      .flatMap(({ payments }) => payments)
      .find(({ id }) => id === paymentId);

    if (Boolean(payment?.paidOn) === Boolean(paidOn)) {
      // A second tap keeps the first day and name.
      return { status: "done" };
    }

    if (paidOn && !payment?.mayBePaid) {
      return { status: "invalid" };
    }

    await tx
      .update(tables.contractPayments)
      .set({ paidOn: paidOn ? new Date(paidOn) : null, saidById: paidOn ? staff.userId : null })
      .where(eq(tables.contractPayments.id, paymentId));

    return { status: "done" };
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
