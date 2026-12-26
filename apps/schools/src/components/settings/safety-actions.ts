"use server";

import { runChange } from "@/lib/run-change";
import { changeSchool } from "@zoonk/core/schools/access/run-school-capability";
import { changeAiSettings } from "@zoonk/core/schools/ai/ai-settings";
import { changeNoteKinds } from "@zoonk/core/schools/notes/note-settings";
import { changeHelpers } from "@zoonk/core/schools/safety/helper-settings";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { type z } from "zod";

export async function changeAiAction(
  input: Unchecked<z.input<typeof changeAiSettings.input>>,
): Promise<boolean> {
  const sent = changeAiSettings.input.safeParse(input);
  const answer = sent.success ? await changeSchool(changeAiSettings, sent.data) : null;
  return answer?.status === "ready";
}

export async function changeHelpersAction(sent: Unchecked<z.input<typeof changeHelpers.input>>) {
  return runChange(changeHelpers, sent);
}

export async function changeNoteKindsAction(
  sent: Unchecked<z.input<typeof changeNoteKinds.input>>,
) {
  return runChange(changeNoteKinds, sent);
}
