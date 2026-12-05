"use server";

import { assertAdmin } from "@/lib/admin-guard";
import { postStaffWrite } from "@/lib/staff-approval";
import { type StaffWriteOutcome } from "@/lib/staff-approval-contract";
import { parseFormField } from "@zoonk/utils/form";
import { revalidatePath } from "next/cache";

export async function redraftLessonAction(formData: FormData): Promise<StaffWriteOutcome> {
  const session = await assertAdmin();
  const lessonId = parseFormField(formData, "lessonId") ?? "";

  const { held, response } = await postStaffWrite({
    body: {},
    formData,
    path: `/v1/library/lessons/${encodeURIComponent(lessonId)}/redrafts`,
    sessionToken: session.session.token,
  });

  if (held) {
    return held;
  }

  if (!response.ok) {
    return { approval: null, error: "Could not start writing this lesson. Please try again." };
  }

  revalidatePath(`/lessons/${lessonId}`);

  return { approval: null, error: null };
}
