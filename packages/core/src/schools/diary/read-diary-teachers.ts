import "server-only";
import { asc } from "@zoonk/db";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { type SchoolsDb } from "../access/in-schools";
import { getSchoolDay } from "../access/school-day";
import { getFullName } from "../day/shown-name";
import { toLastDay } from "../roles/role-rules";

/** Whoever gives classes, by the role a school gives them. */
const TEACHES = ["substitute", "teacher", "teacherAlone"];

/** Everyone who gave classes in a class this year, with the school's own days each of them did. */
export async function readDiaryRoles({
  classId,
  db,
  timeZone,
}: {
  classId: string;
  db: SchoolsDb;
  timeZone: string;
}) {
  const roles = await db.query.schoolRoles.findMany({
    orderBy: (row) => [asc(row.startsAt), asc(row.id)],
    where: {
      OR: [{ classId }, { classSubject: { classId } }, { reach: "school", role: "teacherAlone" }],
      role: { in: [...TEACHES] },
    },
    with: { person: true },
  });

  const toSchoolDay = (moment: Date) => toIsoDay(getSchoolDay({ now: moment, timeZone }));

  return roles.map(({ classSubjectId, endsAt, person, role, startsAt }) => ({
    classSubjectId,
    from: toSchoolDay(startsAt),
    isSubstitute: role === "substitute",
    name: getFullName(person),
    personId: person.id,
    until: endsAt && toLastDay({ endsAt, timeZone }),
  }));
}

type DiaryRole = Awaited<ReturnType<typeof readDiaryRoles>>[number];

/** The subject's own when somebody is named for it, and otherwise whoever has the whole class. */
function pickSubject(roles: readonly DiaryRole[], classSubjectId: string): readonly DiaryRole[] {
  const own = roles.filter((role) => role.classSubjectId === classSubjectId);
  return own.length > 0 ? own : roles.filter((role) => role.classSubjectId === null);
}

/**
 * Who taught a subject on a day. Whoever a substitute stands in for is still named, so on a day with both it's the
 * one who took the attendance. When that says nothing, it's the substitute, unless nobody ever said until when:
 * a role somebody forgot to end would sign for the rest of the year.
 */
function findTaughtOn({
  classSubjectId,
  day,
  roles,
  takenBy,
}: {
  classSubjectId: string;
  day: string;
  roles: readonly DiaryRole[];
  takenBy: ReadonlySet<string>;
}): readonly DiaryRole[] {
  const held = roles.filter(({ from, until }) => from <= day && (until === null || day <= until));
  const pick = (is: boolean) => held.filter(({ isSubstitute }) => isSubstitute === is);
  const standingIn = pickSubject(pick(true), classSubjectId);
  const regular = pickSubject(pick(false), classSubjectId);

  if (standingIn.length === 0 || regular.length === 0) {
    return [...standingIn, ...regular];
  }

  const took = [regular, standingIn].find((own) =>
    own.some(({ personId }) => takenBy.has(personId)),
  );

  return took ?? (standingIn.some(({ until }) => until !== null) ? standingIn : regular);
}

/**
 * Who signs for a subject: whoever taught most of these lessons, two when two teach it together, and the latest
 * when it's even. Whoever teaches it now, when the school wrote nobody down for any of them.
 */
export function findSigners({
  classSubjectId,
  lessons,
  roles,
  rolls,
}: {
  classSubjectId: string;
  /** The day of each, in order. */
  lessons: readonly string[];
  roles: readonly DiaryRole[];
  rolls: readonly { classSubjectId: string | null; day: string; takenById: string | null }[];
}): string[] {
  const takenBy = Map.groupBy(
    rolls.filter((roll) => roll.classSubjectId === null || roll.classSubjectId === classSubjectId),
    ({ day }) => day,
  );

  const taught = lessons
    .map((day) =>
      findTaughtOn({
        classSubjectId,
        day,
        roles,
        takenBy: new Set(takenBy.get(day)?.flatMap(({ takenById }) => takenById ?? [])),
      }),
    )
    .filter((own) => own.length > 0);

  const together = Map.groupBy(taught, (own) => own.map(({ personId }) => personId).join(" "));

  const [most] = [...together.values()].toReversed().toSorted((a, b) => b.length - a.length);

  const signers =
    most?.[0] ??
    pickSubject(
      roles.filter(({ until }) => until === null),
      classSubjectId,
    );

  return [...new Map(signers.map(({ name, personId }) => [personId, name])).values()];
}
