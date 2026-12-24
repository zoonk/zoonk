import "server-only";
import { type ChangeCapability, refuse } from "./define-school-capability";
import { type SchoolsDb } from "./in-schools";
import { type FoundTarget } from "./targets";

/**
 * Nothing about a class changes once its year has ended, in any area, but what a capability says may still be
 * put right.
 */
export async function refuseClosedYear({
  capability: { inClosedYear },
  db,
  target: { classId },
}: {
  capability: ChangeCapability;
  db: SchoolsDb;
  target: FoundTarget;
}): Promise<void> {
  const row =
    classId && !inClosedYear
      ? await db.schoolClass.findUnique({
          select: { year: { select: { state: true } } },
          where: { id: classId },
        })
      : null;

  if (row?.year.state === "closed") {
    refuse("yearClosed");
  }
}
