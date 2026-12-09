"use server";

import { GENERATION_WORKFLOWS, dismissGenerationFailures } from "@/data/ai/get-generation-failures";
import { assertAdmin } from "@/lib/admin-guard";
import { parseFormField } from "@zoonk/utils/form";
import { isUuid } from "@zoonk/utils/uuid";
import { revalidatePath } from "next/cache";

/**
 * One record's failed attempt when the form names it (`targetId`, `run`), else everything open in
 * its kind, or in every kind when it names none.
 */
export async function dismissGenerationFailuresAction(formData: FormData): Promise<void> {
  await assertAdmin();

  const kind = parseFormField(formData, "workflow");
  const targetId = parseFormField(formData, "targetId");
  const run = parseFormField(formData, "run");
  const workflow = GENERATION_WORKFLOWS.find((item) => item === kind);

  if (kind && !workflow) {
    throw new Error("Invalid kind");
  }

  if (targetId !== null && !(workflow && isUuid(targetId) && run !== null)) {
    throw new Error("Invalid failure");
  }

  await dismissGenerationFailures({
    only: targetId !== null && run !== null ? { run, targetId } : undefined,
    workflows: workflow ? [workflow] : GENERATION_WORKFLOWS,
  });

  // Home's alert, the AI page and the record's own page all count it.
  revalidatePath("/", "layout");
}
