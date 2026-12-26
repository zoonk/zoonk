"use server";

import { runChange } from "@/lib/run-change";
import { exportResults } from "@zoonk/core/schools/results/export-results";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { type z } from "zod";

export async function exportResultsAction(sent: Unchecked<z.input<typeof exportResults.input>>) {
  return runChange(exportResults, sent);
}
