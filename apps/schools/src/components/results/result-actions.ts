"use server";

import { type AskedReportFile, askedReportSchema } from "@/lib/workbook/asked-report";
import { mayTakeClassReport } from "@zoonk/core/schools/results/export-class-report";
import { mayTakeSchoolReport } from "@zoonk/core/schools/results/export-results";
import { mayTakeTownResults } from "@zoonk/core/schools/results/export-town";
import { type Unchecked } from "@zoonk/utils/unchecked";

/** Whether they may download it now, which asks for the second step while a page still can. */
export async function askToTakeReportAction(sent: Unchecked<AskedReportFile>) {
  const { data, error } = askedReportSchema.safeParse(sent);

  if (!data) {
    return { message: error.message, status: "invalid" as const };
  }

  if (data.of === "class") {
    const { of: _of, ...asked } = data;
    return mayTakeClassReport(asked);
  }

  if (data.of === "school") {
    const { of: _of, ...asked } = data;
    return mayTakeSchoolReport(asked);
  }

  const { of: _of, ...asked } = data;
  return mayTakeTownResults(asked);
}
