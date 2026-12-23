import "server-only";
import { type SchoolsDb } from "./in-schools";
import { openOn } from "./school-day";
import { type SchoolFacts } from "./school-facts";
import { type SchoolCaller } from "./who";

type StaffReach =
  | { classId: string; classSubjectId: string; kind: "classSubject" }
  | { classId: string; kind: "class" }
  | { kind: "school"; schoolIds: string[] }
  | { kind: "student"; studentId: string };

type OpenEnrollment = { classId: string; id: string };

/** One reason someone may be here now: a role, a child, or their own enrollment. */
export type Grant = { personId: string; schoolId: string } &
  /** Messages sent to this person: about nobody, or about a child they still may hear about. */
  (
    | {
        audience: "recipient";
        childIds: string[];
        /** The one a link opened. Null opens them all. */
        onlyDeliveryId: string | null;
      }
    | {
        audience: "family";
        childId: string;
        enrollments: OpenEnrollment[];
        from: { guardianId: string };
      }
    | { audience: "staff"; from: { roleId: string }; reach: StaffReach; role: string }
    | { audience: "student"; enrollments: OpenEnrollment[]; from: { enrollmentIds: string[] } }
  );

/** Whom a capability can be for. A message's recipient is its family. */
export type SchoolAudience = Exclude<Grant["audience"], "recipient">;

type Input = {
  db: SchoolsDb;
  /** Counts a role that ended after this too, for what someone sent before it did. */
  endedAfter?: Date;
  now: Date;
  schools: readonly SchoolFacts[];
};

function listPeople({ places }: SchoolCaller): string[] {
  return places.map(({ personId }) => personId);
}

function getStaffReach(
  role: {
    classId: string | null;
    classSubject: { classId: string; id: string } | null;
    reach: string;
    schoolId: string;
    studentId: string | null;
  },
  schools: readonly SchoolFacts[],
): StaffReach | null {
  if (role.reach === "school") {
    return { kind: "school", schoolIds: [role.schoolId] };
  }

  if (role.reach === "network") {
    const inside = schools.filter(({ parentId }) => parentId === role.schoolId);
    return { kind: "school", schoolIds: [role.schoolId, ...inside.map(({ id }) => id)] };
  }

  if (role.classSubject) {
    const { classId, id } = role.classSubject;
    return { classId, classSubjectId: id, kind: "classSubject" };
  }

  if (role.classId) {
    return { classId: role.classId, kind: "class" };
  }

  return role.studentId ? { kind: "student", studentId: role.studentId } : null;
}

async function listStaffGrants({
  db,
  endedAfter,
  now,
  personIds,
  schools,
}: Input & { personIds: string[] }): Promise<Grant[]> {
  const roles = await db.schoolRole.findMany({
    include: { classSubject: { select: { classId: true, id: true } } },
    where: {
      OR: [{ endsAt: null }, { endsAt: { gt: endedAfter ?? now } }],
      personId: { in: personIds },
      startsAt: { lte: now },
    },
  });

  return roles.flatMap((role): Grant[] => {
    const reach = getStaffReach(role, schools);

    return reach
      ? [
          {
            audience: "staff",
            from: { roleId: role.id },
            personId: role.personId,
            reach,
            role: role.role,
            schoolId: role.schoolId,
          },
        ]
      : [];
  });
}

async function listFamilyGrants({
  caller,
  db,
  now,
  schools,
}: Input & { caller: SchoolCaller }): Promise<Grant[]> {
  const guardians = await db.guardian.findMany({
    include: {
      child: {
        select: {
          enrollments: { select: { classId: true, id: true }, where: openOn({ now, schools }) },
        },
      },
    },
    where: { OR: [{ maySee: true }, { getsMessages: true }], adultId: { in: listPeople(caller) } },
  });

  // A link opens its own message. Everything else waits for the contact to be proven.
  const linked = new Set(
    caller.places.flatMap(({ deliveryId, personId }) => (deliveryId ? [personId] : [])),
  );

  const children = guardians.flatMap((guardian): Grant[] =>
    guardian.maySee && !linked.has(guardian.adultId)
      ? [
          {
            audience: "family",
            childId: guardian.childId,
            enrollments: guardian.child.enrollments,
            from: { guardianId: guardian.id },
            personId: guardian.adultId,
            schoolId: guardian.schoolId,
          },
        ]
      : [],
  );

  const recipients = caller.places.map(({ deliveryId = null, personId, schoolId }): Grant => ({
    audience: "recipient",
    childIds: guardians.filter(({ adultId }) => adultId === personId).map(({ childId }) => childId),
    onlyDeliveryId: deliveryId,
    personId,
    schoolId,
  }));

  return [...children, ...recipients];
}

/**
 * A student is in only while an enrollment is open, in a school that keeps records and has named two people
 * to answer when one asks for someone.
 */
async function listStudentGrants({
  db,
  now,
  personIds,
  schools,
}: Input & { personIds: string[] }): Promise<Grant[]> {
  const ready = schools.filter(({ keepsRecords, settings }) => {
    const [first, second] = settings.helpers;
    return keepsRecords && first && second;
  });

  if (ready.length === 0) {
    return [];
  }

  const enrollments = await db.enrollment.findMany({
    select: { classId: true, id: true, personId: true, schoolId: true },
    where: { AND: openOn({ now, schools: ready }), personId: { in: personIds } },
  });

  return [...new Set(enrollments.map(({ personId }) => personId))].flatMap((personId): Grant[] => {
    const own = enrollments.filter((enrollment) => enrollment.personId === personId);
    const [first] = own;

    return first
      ? [
          {
            audience: "student",
            enrollments: own.map(({ classId, id }) => ({ classId, id })),
            from: { enrollmentIds: own.map(({ id }) => id) },
            personId,
            schoolId: first.schoolId,
          },
        ]
      : [];
  });
}

/** Everything this caller may be here for, read fresh, with the schools they reach already named. */
export async function listGrants({
  caller,
  ...input
}: Input & { caller: SchoolCaller }): Promise<Grant[]> {
  const personIds = listPeople(caller);

  if (caller.kind === "student") {
    return listStudentGrants({ ...input, personIds });
  }

  if (caller.kind === "family") {
    return listFamilyGrants({ ...input, caller });
  }

  // One transaction has one connection, so these take turns.
  const staff = await listStaffGrants({ ...input, personIds });
  return [...staff, ...(await listFamilyGrants({ ...input, caller }))];
}
