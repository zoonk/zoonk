import "server-only";
import { randomUUIDv7 } from "node:crypto";
import { normalizeString } from "@zoonk/utils/string";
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

async function saveSubjects({
  classes,
  saving: { db, list, place },
}: {
  classes: SavedClasses;
  saving: Saving;
}): Promise<{ idOf: Map<string, string>; made: string[] }> {
  const known = findSubjects(place);

  const wanted = list.staff.flatMap(({ classKeys, subjects }) =>
    classKeys.flatMap((key) => {
      const classId = classes.idOf.get(key);

      return subjects.flatMap((subject) => {
        const subjectKey = known.get(normalizeString(subject));
        return classId && subjectKey ? [{ classId, subjectKey }] : [];
      });
    }),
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
  classes,
  personId,
  place,
  subjectIds,
  teacher,
}: {
  classes: SavedClasses;
  personId: string;
  place: Place;
  subjectIds: Ids;
  teacher: ListStaff;
}): RoleRow[] {
  const known = findSubjects(place);

  const rows = teacher.classKeys.flatMap((key): RoleRow[] => {
    const classId = classes.idOf.get(key);

    const own = teacher.subjects.flatMap((subject): RoleRow[] => {
      const classSubjectId = subjectIds.get(`${classId} ${known.get(normalizeString(subject))}`);

      return classSubjectId
        ? [{ classSubjectId, personId, reach: "classSubject", role: "teacher" }]
        : [];
    });

    if (own.length > 0) {
      return own;
    }

    return classId ? [{ classId, personId, reach: "schoolClass", role: "teacher" }] : [];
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
  const { canGiveRoles, db, list, place } = saving;

  const subjects = canGiveRoles
    ? await saveSubjects({ classes, saving })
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
    if (!canGiveRoles) {
      return [{ id: randomUUIDv7(), personId, reach: "schoolClass", role }];
    }

    const own: RoleRow[] =
      role === "teacher"
        ? toTeacherRoles({ classes, personId, place, subjectIds: subjects.idOf, teacher: person })
        : [{ personId, reach: "school", role }];

    return own.map((row) => ({ ...row, id: randomUUIDv7() }));
  });

  await db.schoolRole.createMany({ data: rows });
  return { roles: rows.map(({ id }) => id), subjects: subjects.made };
}
