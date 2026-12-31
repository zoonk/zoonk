import "server-only";
import { type Filter, type SchoolReach as SchoolReachKind, sql } from "@zoonk/db";
import { type SchoolsDb } from "./in-schools";
import { getSchoolDay, keepYearNow, letsInOn, openOn } from "./school-day";
import { type SchoolFacts } from "./school-facts";
import { type SchoolCaller } from "./who";

type StaffReach =
  | { classId: string; classSubjectId: string; kind: "classSubject" }
  | {
      classId: string;
      /** Its subjects that name another teacher, which are that one's. */
      exceptIds: string[];
      kind: "class";
    }
  | { kind: "school"; schoolIds: string[] }
  | { kind: "student"; studentId: string };

type OpenEnrollment = { classId: string; gradeKey: string; id: string; personId: string };

/** One reason someone may be here now: a role, a child, or their own enrollment. */
export type Grant = { personId: string; schoolId: string } &
  /** Messages sent to this person: about nobody, or about a child they still may hear about. */
  (
    | {
        audience: "recipient";
        childIds: string[];
        /** Of those, the ones they may also see, which a message with marks in it asks for. */
        seenIds: string[];
        /** The one a link opened. Null opens them all. */
        onlyDeliveryId: string | null;
      }
    | {
        audience: "family";
        childId: string;
        enrollments: OpenEnrollment[];
        from: { guardianId: string };
      }
    | {
        audience: "staff";
        /** When it ends by itself, in milliseconds. Null for good. */
        endsAt: number | null;
        from: { roleId: string };
        reach: StaffReach;
        role: string;
      }
    | { audience: "student"; enrollments: OpenEnrollment[]; from: { enrollmentIds: string[] } }
  );

/** What someone is while the school names them to answer a student who asks for a person. */
export const HELPER_ROLE = "answersStudents";

/** Whom a capability can be for. A message's recipient is its family. */
export type SchoolAudience = Exclude<Grant["audience"], "recipient">;

type Input = {
  db: SchoolsDb;
  /** Counts a role that ended after this too, for what someone sent before it did. */
  endedAfter?: Date;
  now: Date;
  schools: readonly SchoolFacts[];
};

type RoleRow = {
  classId: string | null;
  classSubjectId: string | null;
  endsAt: number | null;
  /** In a class they have whole, the subjects somebody else is named for. */
  exceptIds: string[];
  id: string;
  personId: string;
  reach: SchoolReachKind;
  role: string;
  schoolId: string;
  studentId: string | null;
};

type GuardianRow = {
  adultId: string;
  childId: string;
  enrollments: OpenEnrollment[];
  id: string;
  maySee: boolean;
  schoolId: string;
};

function getStaffReach(role: RoleRow, schools: readonly SchoolFacts[]): StaffReach | null {
  if (role.reach === "school") {
    return { kind: "school", schoolIds: [role.schoolId] };
  }

  if (role.reach === "network") {
    const inside = schools.filter(({ parentId }) => parentId === role.schoolId);
    return { kind: "school", schoolIds: [role.schoolId, ...inside.map(({ id }) => id)] };
  }

  if (role.classSubjectId && role.classId) {
    const { classId, classSubjectId } = role;
    return { classId, classSubjectId, kind: "classSubject" };
  }

  if (role.classId) {
    return { classId: role.classId, exceptIds: role.exceptIds, kind: "class" };
  }

  return role.studentId ? { kind: "student", studentId: role.studentId } : null;
}

/**
 * Every read and change starts here, so it's one trip to the database: the roles of these people that are
 * live now, and the children they may see or hear about, with the classes each is in today.
 */
async function readRows({
  caller,
  db,
  endedAfter,
  now,
}: Input & { caller: SchoolCaller }): Promise<{ guardians: GuardianRow[]; roles: RoleRow[] }> {
  const personIds = caller.places.map(({ personId }) => personId);

  const [rows] = (
    await db.execute<{ guardians: GuardianRow[]; roles: RoleRow[] }>(sql`
    SELECT
      COALESCE((
        SELECT jsonb_agg(jsonb_build_object(
          'id', role.id, 'schoolId', role.school_id, 'personId', role.person_id, 'role', role.role,
          'reach', role.reach, 'classId', COALESCE(role.class_id, subject.class_id),
          'classSubjectId', role.class_subject_id, 'studentId', role.student_id,
          'endsAt', extract(epoch FROM role.ends_at) * 1000,
          'exceptIds', CASE WHEN role.role = 'teacher' AND role.class_id IS NOT NULL THEN COALESCE((
            SELECT jsonb_agg(DISTINCT other.class_subject_id)
            FROM class_subjects of_class JOIN school_roles other ON other.class_subject_id = of_class.id
            WHERE of_class.class_id = role.class_id AND other.role = 'teacher'
              AND other.starts_at <= ${now}::timestamp
              AND (other.ends_at IS NULL OR other.ends_at > ${now}::timestamp)
              AND NOT EXISTS (
                SELECT 1 FROM school_roles own WHERE own.class_subject_id = of_class.id
                  AND own.role = 'teacher' AND own.person_id = role.person_id
                  AND own.starts_at <= ${now}::timestamp
                  AND (own.ends_at IS NULL OR own.ends_at > ${now}::timestamp))
          ), '[]') ELSE '[]' END
        ) ORDER BY role.id)
        FROM school_roles role LEFT JOIN class_subjects subject ON subject.id = role.class_subject_id
        WHERE role.person_id = ANY (${sql.param(personIds)}::uuid[]) AND role.starts_at <= ${now}::timestamp
          AND (role.ends_at IS NULL OR role.ends_at > ${endedAfter ?? now}::timestamp)
      ), '[]') AS roles,
      COALESCE((
        SELECT jsonb_agg(jsonb_build_object(
          'id', guardian.id, 'schoolId', guardian.school_id, 'adultId', guardian.adult_id,
          'childId', guardian.child_id, 'maySee', guardian.may_see,
          'enrollments', COALESCE((
            SELECT jsonb_agg(jsonb_build_object('id', enrollment.id, 'classId', enrollment.class_id,
              'gradeKey', enrollment.grade_key, 'personId', enrollment.person_id))
            FROM enrollments enrollment JOIN schools school ON school.id = enrollment.school_id
            WHERE enrollment.person_id = guardian.child_id
              AND enrollment.starts_on <= (${now}::timestamp AT TIME ZONE 'UTC' AT TIME ZONE school.time_zone)::date
              AND (enrollment.ends_on IS NULL
                OR enrollment.ends_on >= (${now}::timestamp AT TIME ZONE 'UTC' AT TIME ZONE school.time_zone)::date)
          ), '[]')
        ) ORDER BY guardian.id)
        FROM guardians guardian
        WHERE guardian.adult_id = ANY (${sql.param(personIds)}::uuid[]) AND (guardian.may_see OR guardian.gets_messages)
      ), '[]') AS guardians`)
  ).rows;

  return rows ?? { guardians: [], roles: [] };
}

function toStaffGrants(roles: readonly RoleRow[], schools: readonly SchoolFacts[]): Grant[] {
  return roles.flatMap((role): Grant[] => {
    const reach = getStaffReach(role, schools);
    const { endsAt, id, personId, schoolId } = role;

    return reach
      ? [
          {
            audience: "staff",
            endsAt,
            from: { roleId: id },
            personId,
            reach,
            role: role.role,
            schoolId,
          },
        ]
      : [];
  });
}

/** Whoever the school named to answer reaches every student who asks, for as long as they work there. */
function toHelperGrants(roles: readonly RoleRow[], schools: readonly SchoolFacts[]): Grant[] {
  return schools.flatMap(({ id: schoolId, settings }) =>
    settings.helpers.flatMap((personId): Grant[] => {
      const role = roles.find((row) => row.personId === personId && row.schoolId === schoolId);
      const reach = { kind: "school" as const, schoolIds: [schoolId] };

      return role
        ? [
            {
              audience: "staff",
              endsAt: role.endsAt,
              from: { roleId: role.id },
              personId,
              reach,
              role: HELPER_ROLE,
              schoolId,
            },
          ]
        : [];
    }),
  );
}

function toFamilyGrants(guardians: readonly GuardianRow[], caller: SchoolCaller): Grant[] {
  // A link opens its own message. Everything else waits for the contact to be proven.
  const linked = new Set(
    caller.places.flatMap(({ deliveryId, personId }) => (deliveryId ? [personId] : [])),
  );

  const children = guardians.flatMap(
    ({ adultId, childId, enrollments, id, maySee, schoolId }): Grant[] =>
      maySee && !linked.has(adultId)
        ? [
            {
              audience: "family",
              childId,
              enrollments,
              from: { guardianId: id },
              personId: adultId,
              schoolId,
            },
          ]
        : [],
  );

  const recipients = caller.places.map(({ deliveryId = null, personId, schoolId }): Grant => {
    const own = guardians.filter(({ adultId }) => adultId === personId);

    return {
      audience: "recipient",
      childIds: own.map(({ childId }) => childId),
      onlyDeliveryId: deliveryId,
      personId,
      schoolId,
      seenIds: own.flatMap(({ childId, maySee }) => (maySee ? [childId] : [])),
    };
  });

  return [...children, ...recipients];
}

/** Its plan is over, and so are the days to read its records. A student is told, and nobody says why. */
export function hasLeft({ plan }: Pick<SchoolFacts, "plan">): boolean {
  return plan.state === "closed";
}

/** Whether it's a reason to be at this school. A town's role is one at many. */
export function isOfSchool(grant: Grant, schoolId: string): boolean {
  return grant.audience === "staff" && grant.reach.kind === "school"
    ? grant.reach.schoolIds.includes(schoolId)
    : grant.schoolId === schoolId;
}

/**
 * A school that keeps records, has named two people to answer when a student asks for someone, and hasn't
 * left.
 */
export function letsStudentsIn(
  school: Pick<SchoolFacts, "keepsRecords" | "plan" | "settings">,
): boolean {
  const [first, second] = school.settings.helpers;
  return school.keepsRecords && Boolean(first && second) && !hasLeft(school);
}

/**
 * A student is in only while an enrollment is open, and as long as what let them in would do it again: a key for
 * a class they left, or a year that's closed, may be in anybody's hands. Their own email is theirs in any class,
 * and on a record that was joined to this one too.
 */
async function listStudentGrants({
  caller,
  db,
  now,
  schools,
}: Input & { caller: SchoolCaller }): Promise<Grant[]> {
  const ready = schools.filter((school) => letsStudentsIn(school));

  const open = letsInOn({ now, schools: ready });

  const letIn = caller.places.flatMap(({ emailId, keyId, personId }): Filter<"enrollments">[] => {
    if (emailId) {
      const email = { studentEmails: { id: emailId } };
      return [{ person: { OR: [email, { merged: email }], enrollments: open }, personId }];
    }

    return keyId ? [{ person: { enrollments: { ...open, keys: { id: keyId } } }, personId }] : [];
  });

  if (ready.length === 0 || letIn.length === 0) {
    return [];
  }

  const enrollments = await db.query.enrollments.findMany({
    columns: {
      classId: true,
      endsOn: true,
      gradeKey: true,
      id: true,
      kind: true,
      personId: true,
      schoolId: true,
      startsOn: true,
    },
    where: { AND: [openOn({ now, schools: ready })], OR: letIn },
    with: { schoolClass: { columns: { yearId: true } } },
  });

  return [...Map.groupBy(enrollments, ({ personId }) => personId)].flatMap(
    ([personId, places]): Grant[] => {
      const school = ready.find(({ id }) => id === places[0]?.schoolId);
      // Next year's class is theirs once they're in it.
      const own = school
        ? keepYearNow(places, getSchoolDay({ now, timeZone: school.timeZone }))
        : [];

      const [first] = own;

      return first
        ? [
            {
              audience: "student",
              enrollments: own.map(({ classId, gradeKey, id }) => ({
                classId,
                gradeKey,
                id,
                personId,
              })),
              from: { enrollmentIds: own.map(({ id }) => id) },
              personId,
              schoolId: first.schoolId,
            },
          ]
        : [];
    },
  );
}

/** Everything this caller may be here for, read fresh, with the schools they reach already named. */
export async function listGrants(input: Input & { caller: SchoolCaller }): Promise<Grant[]> {
  const { caller, schools } = input;

  if (caller.kind === "student") {
    return listStudentGrants(input);
  }

  const { guardians, roles } = await readRows(input);
  const families = toFamilyGrants(guardians, caller);
  // A family's session is a parent's, whatever else that parent is at the school.
  return caller.kind === "adult"
    ? [...toStaffGrants(roles, schools), ...toHelperGrants(roles, schools), ...families]
    : families;
}
