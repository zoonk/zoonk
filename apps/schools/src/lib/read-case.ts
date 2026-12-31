import "server-only";
import { getAbsences } from "@zoonk/core/schools/absences/get-absences";
import { isUuid } from "@zoonk/utils/uuid";
import { notFound } from "next/navigation";
import { readyOrMissing } from "./ready-or-missing";

/** One child nobody has heard from. Null once somebody closed it, which may be while this very page opens. */
export async function readCase({ absenceId, school }: { absenceId: string; school: unknown }) {
  if (!isUuid(school) || !isUuid(absenceId)) {
    notFound();
  }

  const answer = await getAbsences({ schoolId: school });

  if (answer.status === "signedOut") {
    return { status: "signedOut" as const };
  }

  const { absences, ...seen } = readyOrMissing(answer);

  return {
    absence: absences.find((one) => one.absenceId === absenceId) ?? null,
    schoolId: school,
    seen,
    status: "ready" as const,
  };
}
