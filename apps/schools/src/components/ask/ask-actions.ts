"use server";

import { runChange } from "@/lib/run-change";
import { exportAnswer } from "@zoonk/core/schools/ask/export-answer";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { type z } from "zod";

export async function exportAnswerAction(sent: Unchecked<z.input<typeof exportAnswer.input>>) {
  return runChange(exportAnswer, sent);
}
