import "server-only";
import { type Filter, type SchoolAdmission, type TransactionClient, db } from "@zoonk/db";
import { type SchoolsDb } from "../access/in-schools";
import { type SchoolFacts } from "../access/school-facts";
import { findPlace } from "../places/find-place";

/** Nobody said no to it and nothing ended it, so it's the one the teacher is on. */
export const OPEN_ADMISSION = {
  colleagueSaidNoAt: { isNull: true },
  refusedAt: { isNull: true },
  stoppedAt: { isNull: true },
} satisfies Filter<"schoolAdmissions">;

/** The colleague said yes, and our team hasn't answered. */
export const ADMISSION_TO_CHECK = {
  ...OPEN_ADMISSION,
  approvedAt: { isNull: true },
  colleagueSaidYesAt: { isNotNull: true },
} satisfies Filter<"schoolAdmissions">;

/** What a school's own rights may read. How our team checked it stays with our team. */
const OWN_COLUMNS = { checkNote: false, checkedById: false } as const;

export type OwnAdmission = Omit<SchoolAdmission, keyof typeof OWN_COLUMNS>;

export function readOpenAdmission(client: SchoolsDb): Promise<OwnAdmission | null> {
  return client.query.schoolAdmissions
    .findFirst({ columns: OWN_COLUMNS, where: OPEN_ADMISSION })
    .then((row) => row ?? null);
}

export function readLastAdmission(client: SchoolsDb): Promise<OwnAdmission | null> {
  return client.query.schoolAdmissions
    .findFirst({ columns: OWN_COLUMNS, orderBy: { createdAt: "desc" } })
    .then((row) => row ?? null);
}

/** The open request a colleague was named in, for whoever holds their link. */
export function readAdmissionOf(
  { colleagueId, schoolId }: { colleagueId: string; schoolId: string },
  client: Pick<TransactionClient, "query"> = db,
): Promise<SchoolAdmission | null> {
  return client.query.schoolAdmissions
    .findFirst({
      where: { ...OPEN_ADMISSION, acceptedAt: { isNotNull: true }, colleagueId, schoolId },
    })
    .then((row) => row ?? null);
}

/**
 * From what age a teacher alone may ask to let students in. Null where nobody read a law that clearly allows it, and
 * for a school, whose own agreement does it.
 */
export function readAgeAlone({
  isConfirmed,
  kind,
  place,
}: Pick<SchoolFacts, "isConfirmed" | "kind" | "place">): number | null {
  return kind === "solo" && !isConfirmed
    ? (findPlace({ code: place }).privacy?.teacherAlone?.from ?? null)
    : null;
}
