"use server";

import { assertAdmin } from "@/lib/admin-guard";
import { type AdminActionState } from "@/lib/use-admin-action-state";
import { labelDisputedTakeForAdmin } from "@zoonk/core/spoken-takes/disputed-takes-admin";
import { parseFormField } from "@zoonk/utils/form";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

const ERRORS = {
  forbidden: "Your account can't label recordings. Log in again as staff.",
  notFound: "This recording was deleted. Go back to the list.",
  unauthorized: "Your session ended. Log in again.",
} as const;

function readWords(formData: FormData, name: string): string[] {
  return formData.getAll(name).filter((value): value is string => typeof value === "string");
}

/**
 * Words for a label the page doesn't ask for are dropped here, so a word picked and then hidden by
 * another label never goes with it. Saved, the page shows the grader beside the label.
 */
export async function saveRecordingLabelAction(
  previous: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  await assertAdmin();

  const takeId = parseFormField(formData, "takeId") ?? "";
  const label = parseFormField(formData, "label");

  const result = await labelDisputedTakeForAdmin({
    flaggedWords: label === "notUnderstandable" ? readWords(formData, "flaggedWords") : [],
    label,
    takeId,
    unscoredWords: label === "unusable" ? [] : readWords(formData, "unscoredWords"),
  });

  if (result.status === "invalid") {
    return { error: result.message, submissionId: previous.submissionId + 1 };
  }

  if (result.status !== "ready") {
    return { error: ERRORS[result.status], submissionId: previous.submissionId + 1 };
  }

  revalidatePath("/feedback/recordings");
  redirect(`/feedback/recordings/${takeId}`);
}
