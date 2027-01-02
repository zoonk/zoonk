import "server-only";
import { getSchoolLook } from "@zoonk/core/schools/schools/get-school-look";
import { getSchoolStart } from "@zoonk/core/schools/schools/get-school-start";
import { isUuid } from "@zoonk/utils/uuid";
import { notFound } from "next/navigation";
import { readyOrMissing } from "./ready-or-missing";

/** The school a setup step is about, from its address, for whoever may see how it works. */
export async function getSetupSchool(schoolId: string) {
  if (!isUuid(schoolId)) {
    notFound();
  }

  const [look, start] = await Promise.all([
    getSchoolLook({ schoolId }),
    getSchoolStart({ schoolId }),
  ]);

  return { school: readyOrMissing(look), start: readyOrMissing(start) };
}
