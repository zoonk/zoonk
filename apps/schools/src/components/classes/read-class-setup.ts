import "server-only";
import { canKeepClasses } from "@/lib/can-open";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getClassSetup } from "@zoonk/core/schools/classes/get-classes";
import { getMyAreas } from "@zoonk/core/schools/schools/my-schools";
import { isUuid } from "@zoonk/utils/uuid";
import { notFound } from "next/navigation";
import { type SavedSetup } from "./class-setup-view";

/**
 * A class for whoever sets it up. Its school comes from the class, whichever one the menu shows, and a closed year
 * is read, never set up.
 */
export async function readClassSetup(classId: string): Promise<SavedSetup> {
  const setup = isUuid(classId) ? readyOrMissing(await getClassSetup({ classId })) : notFound();
  const areas = await getMyAreas({ schoolId: setup.schoolId });
  return canKeepClasses(areas) && setup.year.state !== "closed" ? setup : notFound();
}
