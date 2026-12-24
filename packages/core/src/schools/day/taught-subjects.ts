import "server-only";
import { type SchoolArea } from "../access/areas";
import { checkOpen } from "../access/check-open";
import { type SchoolReach } from "../access/reach";
import { getRoleAccess } from "../access/roles";
import { type SchoolFacts } from "../access/school-facts";
import { roomSchema } from "../classes/class-shape";
import { type YearRules, yearRulesSchema } from "../places/year-schema";
import { heldOn } from "./their-subjects";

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
  const changes = Object.fromEntries(
    Object.entries(school.settings.roles).map(([key, { access }]) => [key, access]),
  );

  return getRoleAccess({ changes, role })[area] === "change";
}

/**
 * Someone there for the whole class teaches the subjects nobody else is named for. A substitute takes them
 * all, since whoever they stand in for is still named.
 */
function isTaughtBy({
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
 * Every subject of every class this person teaches today, in all their schools. For one class, all of it that
 * they reach: whoever looks after a school's classes teaches none of them.
 */
export async function listTaughtSubjects({
  classId,
  now,
  personIds,
  reach,
  schools,
}: {
  classId?: string;
  now: Date;
  personIds: readonly string[];
  reach: SchoolReach;
  schools: readonly SchoolFacts[];
}) {
  const mine = new Set(personIds);
  const isMe = ({ personId }: HeldRole) => mine.has(personId);
  const held = { some: { ...heldOn(now), personId: { in: [...personIds] } } };
  const solo = schools.filter(({ kind }) => kind === "solo").map(({ id }) => id);

  const rows = await reach.classSubject.findMany({
    include: {
      roles: { where: heldOn(now) },
      schoolClass: {
        include: {
          roles: { where: heldOn(now) },
          subjects: { orderBy: { id: "asc" }, select: { id: true } },
          year: true,
        },
      },
    },
    orderBy: { id: "asc" },
    where: {
      ...(classId
        ? { classId }
        : { OR: [{ roles: held }, { schoolClass: { roles: held } }, { schoolId: { in: solo } }] }),
      schoolClass: { year: { state: "open" } },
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
      !(classId || isTaughtBy({ classRoles: schoolClass.roles, isMe, isSolo, subjectRoles: roles }))
    ) {
      return [];
    }

    const mayDo = (area: SchoolArea) =>
      checkOpen(school, { action: "change", area, audiences: ["staff"] }) === "open" &&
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
        subject,
        yearId: schoolClass.yearId,
      },
    ];
  });
}

export type TaughtSubject = Awaited<ReturnType<typeof listTaughtSubjects>>[number];
