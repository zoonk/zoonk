"use server";

import { assertAdmin } from "@/lib/admin-guard";
import { holdOutcome, readApproval } from "@/lib/staff-approval";
import { type StaffWriteOutcome } from "@/lib/staff-approval-contract";
import { renameCourseForAdmin } from "@zoonk/core/courses/rename-course";
import { isStaffWriteHold } from "@zoonk/core/staff/staff-write-hold";
import { safeAsync } from "@zoonk/utils/error";
import { parseFormField } from "@zoonk/utils/form";
import { isUuid } from "@zoonk/utils/uuid";
import { revalidatePath } from "next/cache";

const ERRORS = {
  forbidden: "You can't edit courses.",
  invalidSlug: "Enter a slug with at least one letter or number.",
  notFound: "Course not found.",
  slugTaken: "That slug is already used by another course with the same owner.",
  unauthorized: "You can't edit courses.",
} as const;

/** Answers why it couldn't save, for the dialog that asked; no error means it saved. */
export async function updateCourseAction(formData: FormData): Promise<StaffWriteOutcome> {
  await assertAdmin();

  const id = parseFormField(formData, "id");
  const title = parseFormField(formData, "title");
  const slug = parseFormField(formData, "slug");
  const isTraining = formData.get("isTraining") === "on";

  if (!(isUuid(id) && title && slug)) {
    return { approval: null, error: "Title and slug are required." };
  }

  const { data: result, error } = await safeAsync(() =>
    renameCourseForAdmin({
      approval: readApproval(formData),
      courseId: id,
      isTraining,
      slug,
      title,
    }),
  );

  if (error) {
    return { approval: null, error: "Could not save this course. Please try again." };
  }

  if (isStaffWriteHold(result)) {
    return holdOutcome(result);
  }

  if (result.status !== "renamed") {
    return { approval: null, error: ERRORS[result.status] };
  }

  revalidatePath("/courses");
  revalidatePath(`/courses/${id}`);

  return { approval: null, error: null };
}
