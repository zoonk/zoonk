import "server-only";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { YEAR_ENDED, getOldestToFinish, getSchoolDay } from "../access/school-day";
import { type SchoolFacts } from "../access/school-facts";
import { BEGAN } from "../people/enroll";

/** Whose words these are about, asked at this moment. The runner asked it only of the copy a page opened. */
export async function listHeard(
  db: SchoolsDb,
  {
    adultId,
    childIds,
    hasMarks = false,
  }: {
    adultId: string;
    childIds: readonly string[];
    /** What says how a child is doing is only for who may also see them. */
    hasMarks?: boolean;
  },
): Promise<string[]> {
  const guardians = await db.query.guardians.findMany({
    columns: { childId: true },
    where: {
      OR: [{ maySee: true }, ...(hasMarks ? [] : [{ getsMessages: true }])],
      adultId,
      childId: { in: [...childIds] },
    },
  });

  return guardians.map(({ childId }) => childId);
}

type AtSchool = {
  childIds: readonly string[];
  db: SchoolsDb;
  now: Date;
  school: Pick<SchoolFacts, "timeZone">;
};

/**
 * Whether one of these children is still at the school, or will be when the holidays end. One who left has nothing
 * to answer: what the school wrote stays there to be read.
 */
export async function isStillHere({ childIds, db, now, school }: AtSchool): Promise<boolean> {
  const ids = { in: [...childIds] };
  const today = getSchoolDay({ now, timeZone: school.timeZone });
  const oldest = getOldestToFinish(toIsoDay(today));

  const enrollments = await db.query.enrollments.findMany({
    orderBy: { startsOn: "desc" },
    where: {
      // A class they were to change to and never did says nothing. One planned for them when they left does.
      OR: [{ endsOn: { isNull: true } }, BEGAN, { whyEnded: "left" }],
      person: { OR: [{ id: ids }, { mergedIntoId: ids }, { merged: { id: ids } }] },
    },
    with: { person: { columns: { id: true, mergedIntoId: true } } },
  });

  // The last one of each, whichever of their records it's on.
  const last = Map.groupBy(enrollments, ({ person }) => person.mergedIntoId ?? person.id);

  return [...last.values()].some(([enrollment]) => {
    const { endsOn, whyEnded } = enrollment ?? {};
    return !endsOn || endsOn >= (whyEnded === YEAR_ENDED ? oldest : today);
  });
}

/** Stops an answer about a child this adult may no longer hear about, or who left. */
export async function mustBeTheirs({
  adultId,
  childIds,
  db,
  now,
  school,
}: AtSchool & { adultId: string }): Promise<void> {
  const heard = await listHeard(db, { adultId, childIds });

  if (heard.length === 0) {
    refuse("notFound");
  }

  if (!(await isStillHere({ childIds: heard, db, now, school }))) {
    refuse("hasLeft");
  }
}

/**
 * A paper that comes with an answer about an absence is a doctor's note, so it's for whoever keeps the families'
 * records and decides the reason, and not for a teacher.
 */
export function mayOpenSickNotes(may: (action: "change", area: "contacts") => boolean): boolean {
  return may("change", "contacts");
}
