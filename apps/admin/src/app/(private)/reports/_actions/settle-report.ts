"use server";

import { assertAdmin } from "@/lib/admin-guard";
import { holdOutcome, readApproval } from "@/lib/staff-approval";
import { type StaffWriteOutcome } from "@/lib/staff-approval-contract";
import {
  type ReportSettled,
  keepReportedPage,
  restorePersonPage,
  takeDownPersonPage,
} from "@zoonk/core/people/safety/staff-reports";
import { isStaffWriteHold } from "@zoonk/core/staff/staff-write-hold";
import { ReportReason } from "@zoonk/db/enums";
import { parseFormField } from "@zoonk/utils/form";
import { isUuid } from "@zoonk/utils/uuid";
import { revalidatePath } from "next/cache";
import { z } from "zod";

const MISSING = { approval: null, error: "This page doesn't exist." };

function toOutcome(result: ReportSettled): StaffWriteOutcome {
  if (isStaffWriteHold(result)) {
    return holdOutcome(result);
  }

  if (result.status === "notFound") {
    return { approval: null, error: "Someone settled this one already." };
  }

  if (result.status !== "done") {
    return { approval: null, error: "Only platform admins can settle a report." };
  }

  revalidatePath("/reports");
  return { approval: null, error: null };
}

export async function keepPageAction(formData: FormData): Promise<StaffWriteOutcome> {
  await assertAdmin();
  const id = parseFormField(formData, "id");

  if (!isUuid(id)) {
    return MISSING;
  }

  const isBrand = parseFormField(formData, "kind") === "brand";
  return toOutcome(await keepReportedPage(isBrand ? { organizationId: id } : { personId: id }));
}

export async function takeDownPageAction(formData: FormData): Promise<StaffWriteOutcome> {
  await assertAdmin();
  const personId = parseFormField(formData, "personId");
  const reason = z.enum(ReportReason).safeParse(parseFormField(formData, "reason"));

  if (!isUuid(personId)) {
    return MISSING;
  }

  if (!reason.success) {
    return { approval: null, error: "Pick a reason." };
  }

  return toOutcome(
    await takeDownPersonPage({ approval: readApproval(formData), personId, reason: reason.data }),
  );
}

export async function restorePageAction(formData: FormData): Promise<StaffWriteOutcome> {
  await assertAdmin();
  const personId = parseFormField(formData, "personId");

  return isUuid(personId)
    ? toOutcome(await restorePersonPage({ approval: readApproval(formData), personId }))
    : MISSING;
}
