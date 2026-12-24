import "server-only";
import { randomUUIDv7 } from "node:crypto";
import { normalizeString } from "@zoonk/utils/string";
import { type SchoolsDb } from "../access/in-schools";
import { type Place } from "../places/find-place";
import { type ListStaff } from "./list-contract";
import { type Ids, type SavedClasses, type Saving, pickMade } from "./saving";

/** Subjects in the staff's list that this place has, by any name it gives them. */
function findSubjects(place: Place): Map<string, string> {
  return new Map(
    place.subjects.flatMap(({ key, name }) =>
      [key, ...Object.values(name)].map((word) => [normalizeString(word), key] as const),
    ),
  );
}

type Assignment = { classId: string; subjectKey: string | null };

/**
 * What someone teaches, class by class. A line that names no subject is the whole class, and so is one whose
 * subject we don't know, unless another line says what they teach there.
 */
function listAssignments({
  classes,
  place,
  teacher,
}: {
  classes: SavedClasses;
  place: Place;
  teacher: ListStaff;
}): Assignment[] {
  const known = findSubjects(place);

  const lines = teacher.teaches.flatMap(({ classKeys, subjects }) => {
    const subjectKeys = subjects.flatMap((subject) => known.get(normalizeString(subject)) ?? []);
    const isUnread = subjects.length > 0 && subjectKeys.length === 0;
    const classIds = classKeys.flatMap((key) => classes.idOf.get(key) ?? []);

    return classIds.flatMap((classId) =>
      (subjectKeys.length > 0 ? subjectKeys : [null]).map((subjectKey) => ({
        classId,
        isUnread,
        subjectKey,
      })),
    );
  });

  const named = new Set(lines.flatMap(({ classId, isUnread }) => (isUnread ? [] : [classId])));

  const all = lines
    .filter(({ classId, isUnread }) => !isUnread || !named.has(classId))
    .map(({ classId, subjectKey }): Assignment => ({ classId, subjectKey }));

  return [...new Map(all.map((one) => [`${one.classId} ${one.subjectKey}`, one])).values()];
}

async function saveSubjects({
  assignments,
  db,
}: {
  assignments: Assignment[];
  db: SchoolsDb;
}): Promise<{ idOf: Map<string, string>; made: string[] }> {
  const wanted = assignments.flatMap(({ classId, subjectKey }) =>
    subjectKey ? [{ classId, subjectKey }] : [],
  );

  const rows = [
    ...new Map(wanted.map((one) => [`${one.classId} ${one.subjectKey}`, one])).values(),
  ].map((one) => ({ ...one, id: randomUUIDv7() }));

  await db.classSubject.createMany({ data: rows, skipDuplicates: true });

  const saved = await db.classSubject.findMany({
    select: { classId: true, id: true, subjectKey: true },
    where: { classId: { in: rows.map(({ classId }) => classId) } },
  });

  return {
    idOf: new Map(saved.map(({ classId, id, subjectKey }) => [`${classId} ${subjectKey}`, id])),
    made: pickMade(rows, saved),
  };
}

type RoleRow = {
  classId?: string;
  classSubjectId?: string;
  personId: string;
  reach: "classSubject" | "school" | "schoolClass";
  role: string;
};

/** What a teacher teaches where the list says so, and otherwise nothing until someone gives them a class. */
function toTeacherRoles({
  assignments,
  personId,
  subjectIds,
}: {
  assignments: Assignment[];
  personId: string;
  subjectIds: Ids;
}): RoleRow[] {
  const rows = assignments.map(({ classId, subjectKey }): RoleRow => {
    const classSubjectId = subjectKey && subjectIds.get(`${classId} ${subjectKey}`);

    return classSubjectId
      ? { classSubjectId, personId, reach: "classSubject", role: "teacher" }
      : { classId, personId, reach: "schoolClass", role: "teacher" };
  });

  return rows.length > 0 ? rows : [{ personId, reach: "schoolClass", role: "teacher" }];
}

export async function saveRoles({
  classes,
  ids,
  saving,
}: {
  classes: SavedClasses;
  ids: Ids;
  saving: Saving;
}): Promise<{ roles: string[]; subjects: string[] }> {
  const { can, db, list, place } = saving;

  const assignments = new Map(
    list.staff.map((teacher) => [teacher.id, listAssignments({ classes, place, teacher })]),
  );

  const subjects = can.roles
    ? await saveSubjects({ assignments: [...assignments.values()].flat(), db })
    : { idOf: new Map<string, string>(), made: [] };

  const open = await db.schoolRole.findMany({
    select: { personId: true },
    where: { endsAt: null },
  });

  const working = new Set(open.map(({ personId }) => personId));

  const rows = list.staff.flatMap((person): (RoleRow & { id: string })[] => {
    const personId = ids.get(person.id) ?? person.id;
    const role = person.role ?? person.roleText ?? "teacher";

    if (working.has(personId)) {
      return [];
    }

    // Only someone who may give a role gives one that sees anything. The others are a name with a job.
    if (!can.roles) {
      return [{ id: randomUUIDv7(), personId, reach: "schoolClass", role }];
    }

    const own: RoleRow[] =
      role === "teacher"
        ? toTeacherRoles({
            assignments: assignments.get(person.id) ?? [],
            personId,
            subjectIds: subjects.idOf,
          })
        : [{ personId, reach: "school", role }];

    return own.map((row) => ({ ...row, id: randomUUIDv7() }));
  });

  await db.schoolRole.createMany({ data: rows });
  return { roles: rows.map(({ id }) => id), subjects: subjects.made };
}
