"use server";

import { assertAdmin } from "@/lib/admin-guard";
import { holdOutcome, readApproval } from "@/lib/staff-approval";
import { type StaffWriteOutcome } from "@/lib/staff-approval-contract";
import {
  type SettleAdmissionResult,
  settleAdmission,
  stopAdmission,
} from "@zoonk/core/schools/staff/settle-admission";
import { isStaffWriteHold } from "@zoonk/core/staff/staff-write-hold";
import { parseFormField } from "@zoonk/utils/form";
import { revalidatePath } from "next/cache";

const PROBLEMS: Partial<Record<string, string>> = {
  forbidden: "Only platform admins can answer a teacher.",
  notBothHere: "The teacher and their colleague both need an account, and the colleague's yes.",
  notFound: "Somebody already answered this one, or it's over.",
  notHere: "We read no law there that lets a teacher alone do it.",
  unauthorized: "Only platform admins can answer a teacher.",
};

function toOutcome(result: SettleAdmissionResult): StaffWriteOutcome {
  if (isStaffWriteHold(result)) {
    return holdOutcome(result);
  }

  revalidatePath("/schools", "layout");
  return { approval: null, error: PROBLEMS[result.status] ?? null };
}

const readForm = (formData: FormData) => ({
  admissionId: parseFormField(formData, "admissionId") ?? "",
  approval: readApproval(formData),
  note: parseFormField(formData, "note") || null,
});

export async function settleTeacherAloneAction(formData: FormData): Promise<StaffWriteOutcome> {
  await assertAdmin();

  return toOutcome(
    await settleAdmission({
      ...readForm(formData),
      isApproved: parseFormField(formData, "isApproved") === "yes",
    }),
  );
}

export async function stopTeacherAloneAction(formData: FormData): Promise<StaffWriteOutcome> {
  await assertAdmin();
  return toOutcome(await stopAdmission(readForm(formData)));
}
