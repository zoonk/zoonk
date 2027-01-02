import { askedClassReportSchema } from "@zoonk/core/schools/results/export-class-report";
import { askedSchoolReportSchema } from "@zoonk/core/schools/results/export-results";
import { askedTownReportSchema } from "@zoonk/core/schools/results/export-town";
import { parseJsonOrNull } from "@zoonk/utils/json";
import { z } from "zod";

/** Whose report, and which part of it. */
export const askedReportSchema = z.discriminatedUnion("of", [
  askedClassReportSchema.extend({ of: z.literal("class") }),
  askedSchoolReportSchema.extend({ of: z.literal("school") }),
  askedTownReportSchema.extend({ of: z.literal("town") }),
]);

export type AskedReportFile = z.input<typeof askedReportSchema>;

/** What the address of a download says. Null when it isn't one. */
export function readAskedReport(search: URLSearchParams) {
  return askedReportSchema.safeParse(parseJsonOrNull(search.get("report") ?? "")).data ?? null;
}
