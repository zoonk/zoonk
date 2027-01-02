import "server-only";
import { type Filter, type SchoolAdmission } from "@zoonk/db";
import { type SchoolsDb } from "../access/in-schools";
import { type SchoolFacts } from "../access/school-facts";
import { type AgeAlone, findAgeAlone } from "../places/age-alone";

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

/** By its id, which the database makes in order of time. It writes the date by its own clock's zone. */
export function readLastAdmission(client: SchoolsDb): Promise<OwnAdmission | null> {
  return client.query.schoolAdmissions
    .findFirst({ columns: OWN_COLUMNS, orderBy: { id: "desc" } })
    .then((row) => row ?? null);
}

/** The open request a colleague was named in, once the teacher agreed. */
export function readAdmissionOf(
  client: SchoolsDb,
  colleagueId: string,
): Promise<OwnAdmission | null> {
  return client.query.schoolAdmissions
    .findFirst({
      columns: OWN_COLUMNS,
      where: { ...OPEN_ADMISSION, acceptedAt: { isNotNull: true }, colleagueId },
    })
    .then((row) => row ?? null);
}

/**
 * Whose students they are in a space of one teacher, as the sentence they agreed to says it. The space's own name is the
 * teacher's word for it, such as "My classes", which tells nobody else whose it is.
 */
export function readTeacherAlone(
  client: SchoolsDb,
): Promise<{ name: string; personId: string } | null> {
  return client.query.schoolAdmissions
    .findFirst({
      columns: { acceptedByName: true, askedById: true },
      orderBy: { id: "desc" },
      where: { acceptedByName: { isNotNull: true } },
    })
    .then((row) =>
      row?.acceptedByName ? { name: row.acceptedByName, personId: row.askedById } : null,
    );
}

/** From what age this teacher may ask to let students in. Null for a school, whose own agreement does it. */
export function readAgeAlone({
  isConfirmed,
  kind,
  place,
  settings,
}: Pick<SchoolFacts, "isConfirmed" | "kind" | "place" | "settings">): AgeAlone | null {
  return kind === "solo" && !isConfirmed
    ? findAgeAlone({ changes: settings.place, code: place })
    : null;
}
