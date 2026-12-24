"use server";

import { assertAdmin } from "@/lib/admin-guard";
import { type AdminActionState } from "@/lib/use-admin-action-state";
import { settleLawChange } from "@zoonk/core/requirements/pages/law-pages";
import { parseFormField } from "@zoonk/utils/form";
import { revalidatePath } from "next/cache";

const ERRORS = {
  changedAgain: "The page changed again after you opened this. Read it once more.",
  forbidden: "Only platform admins can settle this.",
  settled: null,
  unauthorized: "Sign in again.",
} as const;

export async function settleLawChangeAction(
  _previousState: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  await assertAdmin();

  const { status } = await settleLawChange({
    hash: parseFormField(formData, "hash") || null,
    now: new Date(),
    url: parseFormField(formData, "url") ?? "",
  });

  revalidatePath("/law-changes");
  return { error: ERRORS[status], submissionId: Date.now() };
}
