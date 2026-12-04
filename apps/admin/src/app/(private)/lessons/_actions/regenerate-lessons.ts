"use server";

import { assertAdmin } from "@/lib/admin-guard";
import { postStaffWrite } from "@/lib/staff-approval";
import { type StaffWriteOutcome } from "@/lib/staff-approval-contract";
import { parseFormField } from "@zoonk/utils/form";
import { revalidatePath } from "next/cache";

export async function regenerateLessonsAction(formData: FormData): Promise<StaffWriteOutcome> {
  const session = await assertAdmin();
  const model = parseFormField(formData, "model") || undefined;
  const promptVersion = parseFormField(formData, "promptVersion") || undefined;

  if (!(model || promptVersion)) {
    return { approval: null, error: "Pick a model or a prompt version first." };
  }

  const { held, response } = await postStaffWrite({
    body: { model, promptVersion },
    formData,
    path: "/v1/library/lessons/regenerations",
    sessionToken: session.session.token,
  });

  if (held) {
    return held;
  }

  if (!response.ok) {
    return { approval: null, error: "Could not start the rewrite. Please try again." };
  }

  revalidatePath("/lessons");

  return { approval: null, error: null };
}
