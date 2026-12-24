import "server-only";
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
  const { action, area, audiences } = capability;
  return { action: "asks" in capability ? capability.asks : action, area, audiences };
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

  const enrollments = await db.enrollment.findMany({
    select: { classId: true },
    where: { AND: openOn({ now, schools: [school] }), personId: target.personId },
  });

  return enrollments.map(({ classId }) => classId);
}

type May = (action: SchoolAction, area: SchoolArea) => boolean;

export type Found = {
  grants: Grant[];
  may: May;
  school: SchoolFacts;
  /** Every school this person is in: a town's role is read by the town's own settings. */
  schools: readonly SchoolFacts[];
  target: FoundTarget;
};

export async function findAllowed({
  asked,
  db,
  endedAfter,
  now,
  reader: { caller, schools },
  target: wanted,
}: {
  asked: Asked;
  db: SchoolsDb;
  endedAfter?: Date;
  now: Date;
  reader: SchoolReader;
  target: SchoolTarget;
}): Promise<Found | null> {
  const every = await listGrants({ caller, db, endedAfter, now, schools });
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

  const may: May = (action, area) => {
    const wants = { action, area, audiences: ["staff"] } as const;

    return (
      checkOpen(school, wants) === "open" &&
      every.some(
        (grant) =>
          grant.audience === "staff" &&
          givesArea({ asked: wants, grant, schools }) &&
          reaches({ grant, openClassIds, target }),
      )
    );
  };

  return grants.length > 0 ? { grants, may, school, schools, target } : null;
}

export function toActor(grant: Grant, schools: readonly SchoolFacts[]): SchoolActor {
  const audience = grant.audience === "recipient" ? "family" : grant.audience;

  return {
    audience,
    canChange: (area) =>
      givesArea({ asked: { action: "change", area, audiences: ["staff"] }, grant, schools }),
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
  const person = await db.schoolPerson.findUnique({
    select: { calledName: true, familyName: true, givenName: true },
    where: { id: personId },
  });

  return [person?.calledName ?? person?.givenName, person?.familyName].filter(Boolean).join(" ");
}

type Given = {
  actor: SchoolActor;
  db: SchoolsDb;
  may: May;
  now: Date;
  reach: SchoolReach;
  school: SchoolFacts;
  target: FoundTarget;
};

export function toGiven({
  area,
  db,
  found: { grants, may, school, schools, target },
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
  return { actor: toActor(grant, schools), db, may, now, reach, school, target };
}
