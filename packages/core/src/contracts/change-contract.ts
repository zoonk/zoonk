import "server-only";
import { type PasskeyAssertion } from "@zoonk/auth/passkeys/passkey-approval-contract";
import { prisma } from "@zoonk/db";
import { getIsoDay, parseIsoDay } from "@zoonk/utils/calendar-day";
import { isUuid } from "@zoonk/utils/uuid";
import { z } from "zod";
import { keepUploadedBlob } from "../library/sources/upload-blob";
import { type StaffSessionRefusal, getStaffSessionUser } from "../staff/_utils/staff-session";
import { approveStaffWrite } from "../staff/staff-write-approval";
import { type StaffWriteHold } from "../staff/staff-write-hold";
import { contractFactsSchema, contractFileSchema } from "./contract-terms";
import { shortenContract } from "./shorten-contract";

type Changed = StaffSessionRefusal | { status: "done" | "invalid" | "notFound" };

/** Ends a plan before its last day. Today is the earliest, since what was used was used. */
export async function endContract({
  approval,
  contractId,
  lastDay,
  timeZone,
  why,
}: {
  approval?: PasskeyAssertion;
  contractId: string;
  lastDay: string;
  timeZone: string;
  why: string;
}): Promise<Changed | StaffWriteHold> {
  const gate = await approveStaffWrite({
    approval,
    write: { contractId, kind: "endContract", lastDay, timeZone, why },
  });

  if (gate.status !== "ready") {
    return gate;
  }

  const contract = isUuid(contractId)
    ? await prisma.organizationContract.findUnique({
        select: { subscriptionId: true },
        where: { id: contractId, state: "agreed" },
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

  const isShorter = await prisma.$transaction((tx) =>
    shortenContract({
      lastDay,
      staffId: gate.userId,
      subscriptionId,
      timeZone,
      tx,
      why: why.trim(),
    }),
  );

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

  const { count } = await prisma.organizationContract.updateMany({
    data: parsed.data,
    where: { id: contractId },
  });

  return { status: count === 1 ? "done" : "notFound" };
}

/** The day a payment came and who said so. `paidOn` null takes it back. It opens and closes nothing. */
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
  await prisma.contractPayment.updateMany({
    data: { paidOn: paidOn && parseIsoDay(paidOn), saidById: paidOn && staff.userId },
    where: { id: paymentId, paidOn: paidOn ? null : { not: null } },
  });

  const exists = await prisma.contractPayment.count({ where: { id: paymentId } });
  return { status: exists === 1 ? "done" : "notFound" };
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

  const { count } = await prisma.contractPayment.updateMany({
    data: parsed.data,
    where: { id: paymentId },
  });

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

  const { count } = isUuid(contractId)
    ? await prisma.organizationContract.updateMany({
        data: { endedAt: new Date(), endedById: staff.userId, endedWhy: why, state: "declined" },
        where: { id: contractId, state: "asked" },
      })
    : { count: 0 };

  return { status: count === 1 ? "done" : "notFound" };
}
