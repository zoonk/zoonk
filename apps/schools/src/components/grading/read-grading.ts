import "server-only";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getCurricula } from "@zoonk/core/schools/settings/get-settings";
import { getSchoolYears } from "@zoonk/core/schools/years/get-years";
import { notFound } from "next/navigation";

/** The year whose rules the settings show: the one the school is in. */
export async function readCurrentYearId(schoolId: string): Promise<string> {
  const { currentId } = readyOrMissing(await getSchoolYears({ schoolId }));
  return currentId ?? notFound();
}

/** Whether there's a curriculum to pick. In a country nobody prepared there's none, and a school brings its own. */
export async function hasCurriculumToPick(schoolId: string): Promise<boolean> {
  const seen = await getCurricula({ yearId: await readCurrentYearId(schoolId) });
  return seen.status === "ready" && seen.data.curricula.length + seen.data.own.length > 0;
}
