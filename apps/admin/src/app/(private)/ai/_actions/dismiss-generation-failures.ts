"use server";

import {
  GENERATION_WORKFLOWS,
  type GenerationWorkflow,
  dismissGenerationFailures,
} from "@/data/ai/get-generation-failures";
import { assertAdmin } from "@/lib/admin-guard";
import { parseFormField } from "@zoonk/utils/form";
import { isUuid } from "@zoonk/utils/uuid";
import { revalidatePath } from "next/cache";

function parseWorkflow(value: string | null): GenerationWorkflow | undefined {
  return GENERATION_WORKFLOWS.find((workflow) => workflow === value);
}

function revalidateFailures() {
  // Home's card, the AI page and the record's own page all count it.
  revalidatePath("/", "layout");
}

/** One record's attempt, as the row or the record's page showed it. */
export async function dismissGenerationFailureAction(formData: FormData): Promise<void> {
  await assertAdmin();

  const workflow = parseWorkflow(parseFormField(formData, "workflow"));
  const targetId = parseFormField(formData, "targetId");
  const run = parseFormField(formData, "run");

  if (!workflow || !isUuid(targetId) || run === null) {
    throw new Error("Invalid failure");
  }

  await dismissGenerationFailures({ attempt: { run, targetId, workflow } });
  revalidateFailures();
}

/** Everything open in the kind on screen, or in every kind, that the list already showed. */
export async function dismissAllGenerationFailuresAction(formData: FormData): Promise<void> {
  await assertAdmin();

  const kind = parseFormField(formData, "workflow");
  const workflow = parseWorkflow(kind);
  const shownAt = new Date(parseFormField(formData, "shownAt") ?? "");

  if ((kind && !workflow) || Number.isNaN(shownAt.getTime())) {
    throw new Error("Invalid failures");
  }

  await dismissGenerationFailures({
    shownAt,
    workflows: workflow ? [workflow] : GENERATION_WORKFLOWS,
  });

  revalidateFailures();
}
