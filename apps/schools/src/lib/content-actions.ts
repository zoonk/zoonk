"use server";

import { getCurrentSchool } from "@/lib/current-school";
import { reportContent } from "@zoonk/core/schools/content/report-content";
import { type Unchecked } from "@zoonk/utils/unchecked";

export async function reportContentAction(
  itemId: Unchecked<string>,
  message: Unchecked<string>,
): Promise<boolean> {
  const current = await getCurrentSchool();

  return (
    current !== null &&
    typeof itemId === "string" &&
    typeof message === "string" &&
    reportContent({ itemId, message, schoolId: current.school.id })
  );
}
