import "server-only";
import { type Filter } from "@zoonk/db";
import { findAgeAlone } from "../places/age-alone";
import { findPlace } from "../places/find-place";
import { liveRole } from "../roles/role-rules";
import { type SchoolsDb } from "./in-schools";
import { openOn } from "./school-day";
import { type SchoolFacts } from "./school-facts";

/** One may be away the day a student needs somebody. */
const FEWEST_HELPERS = 2;

type School = Pick<
  SchoolFacts,
  "admitsStudents" | "id" | "keepsRecords" | "place" | "plan" | "settings" | "timeZone"
>;

/** Its plan is over, and so are the days to read its records. A student is told, and nobody says why. */
export function hasLeft({ plan }: Pick<SchoolFacts, "plan">): boolean {
  return plan.state === "closed";
}

/**
 * A photo of the board may have a child in it, so only a school that answers for its records keeps one, and only where
 * its students log in to see it.
 */
export function takesBoardPhotos(
  school: Pick<School, "keepsRecords" | "plan" | "settings">,
): boolean {
  const { keepsRecords, settings } = school;
  return keepsRecords && settings.helpers.length >= FEWEST_HELPERS && !hasLeft(school);
}

/** A teacher alone whom our team let bring their students in, with no school behind them. */
export function isLetInAlone({
  admitsStudents,
  keepsRecords,
}: Pick<SchoolFacts, "admitsStudents" | "keepsRecords">): boolean {
  return admitsStudents && !keepsRecords;
}

/** The two who said yes, still here and able to log in. With one gone, no student has two adults to ask for. */
async function areBothHere({
  db,
  now,
  school: { settings },
}: {
  db: SchoolsDb;
  now: Date;
  school: Pick<School, "settings">;
}): Promise<boolean> {
  const here = await db.query.schoolPeople.findMany({
    columns: { id: true },
    where: { id: { in: settings.helpers }, logins: true, roles: liveRole(now) },
  });

  return here.length >= FEWEST_HELPERS;
}

/**
 * A school that keeps records, or a teacher alone our team approved, which has named two people to answer when a
 * student asks for someone, and hasn't left.
 */
export async function letsStudentsIn({
  db,
  now,
  school,
}: {
  db: SchoolsDb;
  now: Date;
  school: School;
}): Promise<boolean> {
  const { admitsStudents, keepsRecords, settings } = school;

  if (
    hasLeft(school) ||
    settings.helpers.length < FEWEST_HELPERS ||
    !(keepsRecords || admitsStudents)
  ) {
    return false;
  }

  return keepsRecords || areBothHere({ db, now, school });
}

/**
 * The grades a teacher alone may let in: those the place's own ages, and never the teacher's, put at the age its
 * file says or older. Null when nobody's age is asked: at a school that answers for its students, and where everyone
 * is a grown-up.
 */
export function listGradesLetIn(school: School): string[] | null {
  const alone = findAgeAlone({ changes: school.settings.place, code: school.place });

  if (!isLetInAlone(school) || alone?.from === null) {
    return null;
  }

  const from = alone?.from ?? Number.POSITIVE_INFINITY;

  return findPlace({ code: school.place }).stages.flatMap(({ grades }) =>
    grades.flatMap(({ age, key }) => (age >= from ? [key] : [])),
  );
}

/** Whether a class's students may get in, by every grade it could be. */
export function isOldEnoughToGetIn({
  gradeKeys,
  school,
}: {
  gradeKeys: readonly string[];
  school: School;
}): boolean {
  const letIn = listGradesLetIn(school);
  return letIn === null || (gradeKeys.length > 0 && gradeKeys.every((key) => letIn.includes(key)));
}

function inGradesLetIn(school: School): Filter<"enrollments"> {
  const letIn = listGradesLetIn(school);

  return letIn === null
    ? {}
    : { gradeKey: { in: letIn }, schoolClass: { gradeKeys: { arrayContained: letIn, ne: [] } } };
}

/**
 * Enrollments open today that may be a student's way in. A class of a teacher alone whose grade changes to a younger
 * one closes by itself.
 */
export function mayBeInOn({ now, schools }: { now: Date; schools: readonly School[] }) {
  return {
    OR:
      schools.length === 0
        ? [{ id: { in: [] } }]
        : schools.map((school) => ({
            AND: [openOn({ now, schools: [school] }), inGradesLetIn(school)],
          })),
  } satisfies Filter<"enrollments">;
}

/**
 * Whether a student's way in was closed to them and not only their own key: the plan is over, or a teacher alone may
 * not let them in anymore. It's why nobody is here, so the screen can say so, and never which of them it was.
 */
export async function isClosedToStudent({
  db,
  now,
  personId,
  school,
}: {
  db: SchoolsDb;
  now: Date;
  personId: string;
  school: SchoolFacts;
}): Promise<boolean> {
  if (hasLeft(school)) {
    return true;
  }

  if (school.kind !== "solo") {
    return false;
  }

  if (!(await letsStudentsIn({ db, now, school }))) {
    return true;
  }

  const places = await db.query.enrollments.findMany({
    columns: { gradeKey: true },
    where: { AND: [openOn({ now, schools: [school] })], personId },
    with: { schoolClass: { columns: { gradeKeys: true } } },
  });

  return (
    places.length > 0 &&
    places.every(
      ({ gradeKey, schoolClass: { gradeKeys } }) =>
        !isOldEnoughToGetIn({ gradeKeys: [gradeKey, ...gradeKeys], school }),
    )
  );
}

/**
 * Enrollments whose keys still open: open on a day, in a year nobody closed. On the day a year is closed its
 * students are still in it, and what let them in isn't any use.
 */
export function letsInOn(given: Parameters<typeof mayBeInOn>[0]) {
  return {
    AND: [mayBeInOn(given)],
    schoolClass: { year: { state: { ne: "closed" as const } } },
  } satisfies Filter<"enrollments">;
}
