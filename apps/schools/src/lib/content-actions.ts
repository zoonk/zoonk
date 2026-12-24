"use server";

import { type ContentReport, reportContent } from "@zoonk/core/schools/content/report-content";
import { type Unchecked } from "@zoonk/utils/unchecked";

export async function reportContentAction(sent: Unchecked<ContentReport>): Promise<boolean> {
  return reportContent(sent);
}
