"use server";

import { runChange } from "@/lib/run-change";
import { exportResults } from "@zoonk/core/schools/results/export-results";
import { takeTownResults, takenTownSchema } from "@zoonk/core/schools/results/export-town";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { type z } from "zod";

export async function exportResultsAction(sent: Unchecked<z.input<typeof exportResults.input>>) {
  return runChange(exportResults, sent);
}

export async function exportTownAction(sent: Unchecked<z.input<typeof takenTownSchema>>) {
  const { data, error } = takenTownSchema.safeParse(sent);
  return data ? takeTownResults(data) : { message: error.message, status: "invalid" as const };
}
