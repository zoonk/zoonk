"use server";

import { assertAdmin } from "@/lib/admin-guard";
import { holdOutcome, readApproval } from "@/lib/staff-approval";
import { type StaffWriteOutcome } from "@/lib/staff-approval-contract";
import {
  type ExamWriteResult,
  mergeExamForAdmin,
  mergeExamJobForAdmin,
  moveExamJobForAdmin,
} from "@zoonk/core/library/exams/manage-exams";
import { isStaffWriteHold } from "@zoonk/core/staff/staff-write-hold";
import { parseFormField } from "@zoonk/utils/form";
import { type Route } from "next";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

const REFUSED = "You can't change exams.";

/** The record the write emptied is gone, so staff land on the exam that holds what it had. */
function openExam({
  invalid,
  result,
}: {
  /** Why the two can't be joined. */
  invalid: string;
  result: ExamWriteResult;
}): StaffWriteOutcome {
  if (isStaffWriteHold(result)) {
    return holdOutcome(result);
  }

  if (result.status !== "done") {
    const errors = {
      forbidden: REFUSED,
      invalid,
      notFound: "One of them no longer exists. Search again.",
      unauthorized: REFUSED,
    };

    return { approval: null, error: errors[result.status] };
  }

  revalidatePath("/exams", "layout");
  redirect(`/exams/${result.examId}` as Route);
}

export async function mergeExamAction(formData: FormData): Promise<StaffWriteOutcome> {
  await assertAdmin();

  const result = await mergeExamForAdmin({
    approval: readApproval(formData),
    fromId: parseFormField(formData, "fromId") ?? "",
    intoId: parseFormField(formData, "intoId") ?? "",
  });

  return openExam({ invalid: "An exam can't be merged into itself.", result });
}

export async function mergeExamJobAction(formData: FormData): Promise<StaffWriteOutcome> {
  await assertAdmin();

  const result = await mergeExamJobForAdmin({
    approval: readApproval(formData),
    fromId: parseFormField(formData, "fromId") ?? "",
    intoId: parseFormField(formData, "intoId") ?? "",
  });

  return openExam({ invalid: "Both have to be of the same exam.", result });
}

export async function moveExamJobAction(formData: FormData): Promise<StaffWriteOutcome> {
  await assertAdmin();

  const result = await moveExamJobForAdmin({
    approval: readApproval(formData),
    examBlueprintId: parseFormField(formData, "fromId") ?? "",
    intoId: parseFormField(formData, "intoId"),
    name: parseFormField(formData, "name"),
  });

  return openExam({
    invalid: "It's already there, or it's the only one of its exam. Merge the exam instead.",
    result,
  });
}
