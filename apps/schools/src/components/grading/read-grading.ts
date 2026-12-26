import "server-only";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getSchoolYears } from "@zoonk/core/schools/years/get-years";
import { notFound } from "next/navigation";

/** The year whose rules the settings show: the one the school is in. */
export async function readCurrentYearId(schoolId: string): Promise<string> {
  const { currentId } = readyOrMissing(await getSchoolYears({ schoolId }));
  return currentId ?? notFound();
}
