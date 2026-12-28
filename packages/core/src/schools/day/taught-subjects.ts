import "server-only";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { type SchoolArea } from "../access/areas";
import { checkOpen } from "../access/check-open";
import { type SchoolReach } from "../access/reach";
import { getRoleAccess } from "../access/roles";
import { getSchoolDay } from "../access/school-day";
import { type SchoolFacts } from "../access/school-facts";
import { byClassName } from "../classes/class-order";
import { roomSchema } from "../classes/class-shape";
import { type YearRules, yearRulesSchema } from "../places/year-schema";
import { liveRole } from "../roles/role-rules";

type HeldRole = { personId: string; role: string };

function mayChange({
  area,
  role,
  school,
}: {
  area: SchoolArea;
  role: string;
  school: SchoolFacts;
}): boolean {
  return getRoleAccess({ role, roles: school.settings.roles })[area] === "change";
}

/**
 * Someone there for the whole class teaches the subjects nobody else is named for. A substitute takes them
 * all, since whoever they stand in for is still named.
 */
export function isTaughtBy({
  classRoles,
  isMe,
  isSolo,
  subjectRoles,
}: {
  classRoles: readonly HeldRole[];
  isMe: (role: HeldRole) => boolean;
  isSolo: boolean;
  subjectRoles: readonly HeldRole[];
}): boolean {
  if (isSolo || subjectRoles.some((role) => isMe(role))) {
    return true;
  }

  const mine = classRoles.filter((role) => isMe(role));
  return mine.some(({ role }) => role === "substitute" || subjectRoles.length === 0);
}

/**
 * Every subject of every class this person teaches today, in all their schools. For one class or one
 * subject of it, all that they reach: whoever looks after a school's classes teaches none of them.
 */
export async function listTaughtSubjects({
  classId,
  classSubjectId,
  now,
  personIds,
  reach,
  schools,
}: {
  classId?: string;
  classSubjectId?: string;
  now: Date;
  personIds: readonly string[];
  reach: SchoolReach;
  schools: readonly SchoolFacts[];
}) {
  const isAsked = classId !== undefined || classSubjectId !== undefined;
  const mine = new Set(personIds);
  const isMe = ({ personId }: HeldRole) => mine.has(personId);
  const held = { ...liveRole(now), personId: { in: [...personIds] } };
  const solo = schools.filter(({ kind }) => kind === "solo").map(({ id }) => id);

  const rows = await reach.classSubjects.findMany({
    orderBy: { id: "asc" },
    where: {
      ...(classId && { classId }),
      ...(classSubjectId && { id: classSubjectId }),
      ...(!isAsked && {
        OR: [{ roles: held }, { schoolClass: { roles: held } }, { schoolId: { in: solo } }],
      }),
      schoolClass: { year: { state: "open" } },
    },
    with: {
      roles: { where: liveRole(now) },
      schoolClass: {
        with: {
          roles: { where: liveRole(now) },
          subjects: { columns: { id: true }, orderBy: { id: "asc" } },
          year: true,
        },
      },
    },
  });

  const years = new Map(rows.map(({ schoolClass }) => [schoolClass.yearId, schoolClass.year]));

  const rules = new Map<string, YearRules>(
    [...years].map(([id, year]) => [id, yearRulesSchema.parse(year.rules)]),
  );

  return rows.flatMap(({ roles, schoolClass, ...subject }) => {
    const school = schools.find(({ id }) => id === subject.schoolId);
    const yearRules = rules.get(schoolClass.yearId);
    const isSolo = school?.kind === "solo";

    if (
      !school ||
      !yearRules ||
      !(
        classId ||
        classSubjectId ||
        isTaughtBy({ classRoles: schoolClass.roles, isMe, isSolo, subjectRoles: roles })
      )
    ) {
      return [];
    }

    const mayDo = (area: SchoolArea) =>
      checkOpen(school, { action: "change", area }) === "open" &&
      (isSolo ||
        [...roles, ...schoolClass.roles].some(
          (role) => isMe(role) && mayChange({ area, role: role.role, school }),
        ));

    return [
      {
        className: schoolClass.name,
        gradeKeys: schoolClass.gradeKeys,
        mayCheck: mayDo("work"),
        mayTake: mayDo("attendance"),
        /** Its place among the class's subjects, which names a lesson nobody gave a time. */
        place: schoolClass.subjects.findIndex(({ id }) => id === subject.id) + 1,
        room: roomSchema.parse(schoolClass.room),
        rules: yearRules,
        school,
        /** The first day it was theirs. Null for a teacher alone, whose classes always were. */
        since:
          [...roles, ...schoolClass.roles]
            .filter((role) => isMe(role))
            .map(({ startsAt }) =>
              toIsoDay(getSchoolDay({ now: startsAt, timeZone: school.timeZone })),
            )
            .toSorted()[0] ?? null,
        subject,
        yearId: schoolClass.yearId,
      },
    ];
  });
}

export type TaughtSubject = Awaited<ReturnType<typeof listTaughtSubjects>>[number];

/** By class, and in each class as its school lists the subjects. */
export function sortTaught(taught: readonly TaughtSubject[]): TaughtSubject[] {
  const orderOf = ({ rules, subject }: TaughtSubject) =>
    rules.subjects.findIndex(({ key }) => key === subject.subjectKey);

  return taught.toSorted(
    (a, b) => byClassName(a.className, b.className) || orderOf(a) - orderOf(b),
  );
}
