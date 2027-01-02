"use server";

import { changeSchool } from "@zoonk/core/schools/access/run-school-capability";
import { saveStage, setStagePhoto, showStages } from "@zoonk/core/schools/writing/check-stage";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { type z } from "zod";

export async function saveStageAction(
  input: Unchecked<z.input<typeof saveStage.input>>,
): Promise<boolean> {
  const sent = saveStage.input.safeParse(input);
  const answer = sent.success ? await changeSchool(saveStage, sent.data) : null;
  return answer?.status === "ready";
}

export async function removeStagePhotoAction(
  input: Unchecked<{ classSubjectId: string; enrollmentId: string }>,
): Promise<"failed" | "held" | "removed"> {
  const sent = setStagePhoto.input.safeParse({ ...input, ending: null });
  const answer = sent.success ? await changeSchool(setStagePhoto, sent.data) : null;

  if (answer?.status === "refused" && answer.reason === "held") {
    return "held";
  }

  return answer?.status === "ready" ? "removed" : "failed";
}

/** What it changed, so it can be taken back. Null when nothing was. */
export async function showStagesAction(
  input: Unchecked<z.input<typeof showStages.input>>,
): Promise<string[] | null> {
  const sent = showStages.input.safeParse(input);
  const answer = sent.success ? await changeSchool(showStages, sent.data) : null;
  return answer?.status === "ready" ? answer.data.workIds : null;
}
