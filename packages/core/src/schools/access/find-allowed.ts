import "server-only";
import { NAME_PARTS } from "../day/shown-name";
import { type SchoolAction, type SchoolArea, asksSecondStep } from "./areas";
import { checkOpen } from "./check-open";
import { type Asked, givesArea, reaches } from "./covers";
import { type SchoolActor, type SchoolCapability } from "./define-school-capability";
import { type Grant, listGrants } from "./grants";
import { type SchoolsDb } from "./in-schools";
import { type SchoolReach, getReach } from "./reach";
import { type SchoolReader } from "./reader";
import { openOn } from "./school-day";
import { type SchoolFacts } from "./school-facts";
import { hasSecondStep } from "./second-step";
import { type FoundTarget, type SchoolTarget, findTarget } from "./targets";

export function toAsked(capability: SchoolCapability): Asked {
  const { action, area, audiences, needsLessons } = capability;
  return { action: "asks" in capability ? capability.asks : action, area, audiences, needsLessons };
}

/**
 * Read before the transaction opens, since it's another connection's, and answered only to someone who may
 * do it: nobody is asked for a step that leads nowhere.
 */
export async function isPastSecondStep({
  capability,
  needed,
  reader,
}: {
  capability: SchoolCapability;
  needed: boolean;
  reader: SchoolReader;
}): Promise<boolean> {
  if (!needed && !asksSecondStep(capability)) {
    return true;
  }

  // Only a student or a family has no second step to take, and what asks for one is never theirs.
  return reader.caller.kind === "adult" && hasSecondStep(reader.caller.sessionId);
}

async function listOpenClassIds({
  db,
  now,
  school,
  target,
}: {
  db: SchoolsDb;
  now: Date;
  school: SchoolFacts;
  target: FoundTarget;
}): Promise<string[]> {
  if (!target.personId || target.classId) {
    return [];
  }

  const enrollments = await db.query.enrollments.findMany({
    columns: { classId: true },
    where: { AND: [openOn({ now, schools: [school] })], personId: target.personId },
  });

  return enrollments.map(({ classId }) => classId);
}

type May = (action: SchoolAction, area: SchoolArea) => boolean;

/** What they may do until a day, counting no role that ends before it. Null for good. */
type MayUntil = (until: Date | null) => May;

export type Found = {
  grants: Grant[];
  may: May;
  mayUntil: MayUntil;
  school: SchoolFacts;
  target: FoundTarget;
  teaches: boolean;
};

/** In a small school a teacher may have the whole of it. Anybody else who has it leads it. */
const WHOLE_SCHOOL_TEACHERS = new Set(["teacher", "teacherAlone"]);

/** A class or a subject of theirs to teach, and not only to look after as a counselor does. */
function isToTeach(grant: Grant, schools: readonly SchoolFacts[]): boolean {
  return (
    grant.audience === "staff" &&
    grant.reach.kind !== "student" &&
    (grant.reach.kind !== "school" || WHOLE_SCHOOL_TEACHERS.has(grant.role)) &&
    givesArea({
      asked: { action: "change", area: "teaching", audiences: ["staff"] },
      grant,
      schools,
    })
  );
}

function lastsUntil(grant: Grant, until: Date | null): boolean {
  return (
    grant.audience !== "staff" ||
    grant.endsAt === null ||
    (until !== null && grant.endsAt >= until.getTime())
  );
}

export async function findAllowed({
  asked,
  db,
  endedAfter,
  now,
  reader: { caller, pageGrants, schools },
  target: wanted,
}: {
  asked: Asked;
  db: SchoolsDb;
  endedAfter?: Date;
  now: Date;
  reader: SchoolReader;
  target: SchoolTarget;
}): Promise<Found | null> {
  const every = pageGrants ?? (await listGrants({ caller, db, endedAfter, now, schools }));
  const giving = every.filter((grant) => givesArea({ asked, grant, schools }));

  if (giving.length === 0) {
    return null;
  }

  const target = await findTarget({ db, schoolIds: schools.map(({ id }) => id), target: wanted });
  const school = target && schools.find(({ id }) => id === target.schoolId);

  if (!target || !school || checkOpen(school, asked) === "absent") {
    return null;
  }

  const openClassIds = await listOpenClassIds({ db, now, school, target });
  const grants = giving.filter((grant) => reaches({ grant, openClassIds, target }));

  const toMay =
    (from: readonly Grant[]): May =>
    (action, area) => {
      const wants = { action, area, audiences: ["staff"] } as const;

      return (
        checkOpen(school, wants) === "open" &&
        from.some(
          (grant) =>
            grant.audience === "staff" &&
            givesArea({ asked: wants, grant, schools }) &&
            reaches({ grant, openClassIds, target }),
        )
      );
    };

  const mayUntil: MayUntil = (until) => toMay(every.filter((grant) => lastsUntil(grant, until)));

  const teaches = every.some(
    (grant) => isToTeach(grant, schools) && reaches({ grant, openClassIds, target }),
  );

  return grants.length > 0
    ? { grants, may: toMay(every), mayUntil, school, target, teaches }
    : null;
}

export function toActor(grant: Grant): SchoolActor {
  const audience = grant.audience === "recipient" ? "family" : grant.audience;

  return {
    audience,
    isLasting: grant.audience !== "staff" || grant.endsAt === null,
    personId: grant.personId,
    role: grant.audience === "staff" ? grant.role : audience,
  };
}

export async function readActorName({
  db,
  personId,
}: {
  db: SchoolsDb;
  personId: string;
}): Promise<string> {
  const person = await db.query.schoolPeople.findFirst({ ...NAME_PARTS, where: { id: personId } });

  return [person?.calledName ?? person?.givenName, person?.familyName].filter(Boolean).join(" ");
}

type Given = {
  actor: SchoolActor;
  db: SchoolsDb;
  may: May;
  mayUntil: MayUntil;
  now: Date;
  reach: SchoolReach;
  school: SchoolFacts;
  target: FoundTarget;
  teaches: boolean;
};

export function toGiven({
  area,
  db,
  found: { may, mayUntil, grants, school, target, teaches },
  grant,
  now,
}: {
  area: SchoolArea;
  db: SchoolsDb;
  found: Found;
  grant: Grant;
  now: Date;
}): Given {
  const reach = getReach({ area, db, grants, now, schools: [school] });

  return { actor: toActor(grant), db, may, mayUntil, now, reach, school, target, teaches };
}
