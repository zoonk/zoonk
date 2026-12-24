import "server-only";
import { type PasskeyAssertion } from "@zoonk/auth/passkeys/passkey-approval-contract";
import { prisma } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { approveStaffWrite } from "../../staff/staff-write-approval";
import { type StaffWriteHold } from "../../staff/staff-write-hold";
import { getAdminAccess } from "../../users/get-admin-access";

type AdminFlagResult<T> =
  | (T & { status: "ready" })
  | { status: "forbidden" }
  | { status: "notFound" }
  | { status: "unauthorized" };

export async function dismissReviewFlagForAdmin(flagId: string): Promise<AdminFlagResult<object>> {
  const access = await getAdminAccess();

  if (access !== "ready") {
    return { status: access };
  }

  if (!isUuid(flagId)) {
    return { status: "notFound" };
  }

  const flag = await prisma.orm.public.ContentReviewFlag.where({ id: flagId }).first();

  if (!flag) {
    return { status: "notFound" };
  }

  await prisma.orm.public.ContentReviewFlag.where({ id: flagId, status: "open" }).updateAndCount({
    resolvedAt: new Date(),
    status: "dismissed",
  });

  return { status: "ready" };
}

/** The open flag a rewrite may start for, once a staff passkey approved rewriting it. */
export async function approveReviewFlagRewrite({
  approval,
  flagId,
}: {
  approval?: PasskeyAssertion;
  flagId: string;
}): Promise<AdminFlagResult<{ flagId: string }> | StaffWriteHold> {
  const gate = await approveStaffWrite({ approval, write: { flagId, kind: "rewriteReviewFlag" } });

  if (gate.status !== "ready") {
    return gate;
  }

  const flag = isUuid(flagId)
    ? await prisma.orm.public.ContentReviewFlag.where({ id: flagId, status: "open" }).first()
    : null;

  return flag ? { flagId: flag.id, status: "ready" } : { status: "notFound" };
}
