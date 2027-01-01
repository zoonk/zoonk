import "server-only";
import { canKeepClasses } from "@/lib/can-open";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getClassSetup } from "@zoonk/core/schools/classes/get-classes";
import { getMyAreas } from "@zoonk/core/schools/schools/my-schools";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { isUuid } from "@zoonk/utils/uuid";
import { notFound } from "next/navigation";
import { type ClassView } from "./class-setup-view";
import { toClassView } from "./to-class-view";

/**
 * A class for whoever sets it up, in their language. Its school comes from the class, whichever one the menu shows,
 * and a closed year is read, never set up.
 */
export async function readClassView(classId: string): Promise<ClassView> {
  const setup = isUuid(classId) ? readyOrMissing(await getClassSetup({ classId })) : notFound();

  const [areas, language] = await Promise.all([
    getMyAreas({ schoolId: setup.schoolId }),
    getAppLocale(),
  ]);

  return canKeepClasses(areas) && setup.year.state !== "closed"
    ? toClassView({ language, setup })
    : notFound();
}
