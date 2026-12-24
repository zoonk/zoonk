import "server-only";
import { showsMarks } from "../messages/message-asks";
import { type SchoolsDb } from "./in-schools";

/** What a capability is about. The runner finds its school, its class and its person from it. */
export type SchoolTarget =
  | { assignment: string }
  | { class: string }
  | { classSubject: string }
  | { delivery: string }
  | { enrollment: string }
  /** What someone does for themselves at the school they work at, whatever their role reaches there. */
  | { ownAt: string }
  | { person: string }
  | { school: string }
  | { session: string }
  /** A time a teacher has for families, which is that teacher's alone. */
  | { slot: string }
  /** Every subject of a class at once, which only whoever has the whole class or school reaches. */
  | { wholeClass: string }
  | { work: string }
  | { year: string };

export type FoundTarget = {
  classId: string | null;
  classSubjectId: string | null;
  /** The enrollments a given work is for. Empty when it's for the whole class. */
  forEnrollmentIds: string[];
  id: string;
  /** About whoever is asking and nobody else. */
  isOwn?: true;
  /** Who sent it, whose copy it is and which children they got it for, when it's a message. */
  message: {
    childIds: string[];
    /** Its sender may still take it back, so it's nobody else's yet. */
    isHeld: boolean;
    recipientId: string;
    senderId: string | null;
    /** A report, which only an adult who may see the child gets. */
    showsMarks: boolean;
  } | null;
  /** Whose it is, for what no role gives anybody else. */
  ownerId: string | null;
  personId: string | null;
  schoolId: string;
};

type TargetKind = SchoolTarget extends infer Target
  ? Target extends unknown
    ? keyof Target
    : never
  : never;

const NOTHING = {
  classId: null,
  classSubjectId: null,
  forEnrollmentIds: [],
  message: null,
  ownerId: null,
  personId: null,
};

const FINDERS: Record<
  Exclude<TargetKind, "ownAt" | "school">,
  (db: SchoolsDb, id: string) => Promise<FoundTarget | null>
> = {
  assignment: async (db, id) => {
    const row = await db.assignment.findUnique({
      select: {
        classId: true,
        classSubjectId: true,
        enrollmentIds: true,
        id: true,
        schoolId: true,
      },
      where: { id },
    });

    if (!row) {
      return null;
    }

    const { enrollmentIds, ...found } = row;
    return { ...NOTHING, ...found, forEnrollmentIds: enrollmentIds };
  },
  class: async (db, id) => {
    const row = await db.schoolClass.findUnique({
      select: { id: true, schoolId: true },
      where: { id },
    });

    return row && { ...NOTHING, ...row, classId: row.id };
  },
  classSubject: async (db, id) => {
    const row = await db.classSubject.findUnique({
      select: { classId: true, id: true, schoolId: true },
      where: { id },
    });

    return row && { ...NOTHING, ...row, classSubjectId: row.id };
  },
  delivery: async (db, id) => {
    const row = await db.messageDelivery.findUnique({
      select: {
        childIds: true,
        id: true,
        message: { select: { aboutId: true, asks: true, senderId: true, undoUntil: true } },
        personId: true,
        schoolId: true,
      },
      where: { id },
    });

    return (
      row && {
        ...NOTHING,
        id: row.id,
        message: {
          childIds: row.childIds,
          isHeld: row.message.undoUntil !== null && row.message.undoUntil > new Date(),
          recipientId: row.personId,
          senderId: row.message.senderId,
          showsMarks: showsMarks(row.message.asks),
        },
        personId: row.message.aboutId,
        schoolId: row.schoolId,
      }
    );
  },
  enrollment: async (db, id) => {
    const row = await db.enrollment.findUnique({
      select: { classId: true, id: true, personId: true, schoolId: true },
      where: { id },
    });

    return row && { ...NOTHING, ...row };
  },
  person: async (db, id) => {
    const row = await db.schoolPerson.findUnique({
      select: { id: true, schoolId: true },
      where: { id },
    });

    return row && { ...NOTHING, ...row, personId: row.id };
  },
  session: async (db, id) => {
    const row = await db.classSession.findUnique({
      select: { classSubject: { select: { classId: true, id: true } }, id: true, schoolId: true },
      where: { id },
    });

    return (
      row && {
        ...NOTHING,
        classId: row.classSubject.classId,
        classSubjectId: row.classSubject.id,
        id: row.id,
        schoolId: row.schoolId,
      }
    );
  },
  slot: async (db, id) => {
    const row = await db.meetingSlot.findUnique({
      select: { id: true, schoolId: true, teacherId: true },
      where: { id },
    });

    return row && { ...NOTHING, id: row.id, ownerId: row.teacherId, schoolId: row.schoolId };
  },
  wholeClass: async (db, id) => {
    const found = await FINDERS.class(db, id);
    // No subject has a class's id, so nobody who's there for one subject reaches it.
    return found && { ...found, classSubjectId: found.id };
  },
  work: async (db, id) => {
    const row = await db.work.findUnique({
      select: {
        assignment: { select: { classSubjectId: true } },
        classId: true,
        id: true,
        personId: true,
        schoolId: true,
      },
      where: { id },
    });

    return (
      row && {
        ...NOTHING,
        classId: row.classId,
        classSubjectId: row.assignment.classSubjectId,
        id: row.id,
        personId: row.personId,
        schoolId: row.schoolId,
      }
    );
  },
  year: async (db, id) => {
    const row = await db.schoolYear.findUnique({
      select: { id: true, schoolId: true },
      where: { id },
    });

    return row && { ...NOTHING, ...row };
  },
};

export function toSchoolTarget(schoolId: string): FoundTarget {
  return { ...NOTHING, id: schoolId, schoolId };
}

/** A class whose school is known already, from the list that found it. */
export function toClassTarget({
  classId,
  schoolId,
}: {
  classId: string;
  schoolId: string;
}): FoundTarget {
  return { ...NOTHING, classId, id: classId, schoolId };
}

export async function findTarget({
  db,
  schoolIds,
  target,
}: {
  db: SchoolsDb;
  schoolIds: readonly string[];
  target: SchoolTarget;
}): Promise<FoundTarget | null> {
  if ("school" in target) {
    return schoolIds.includes(target.school) ? toSchoolTarget(target.school) : null;
  }

  if ("ownAt" in target) {
    const id = target.ownAt;
    return schoolIds.includes(id) ? { ...toSchoolTarget(id), isOwn: true } : null;
  }

  if ("assignment" in target) {
    return FINDERS.assignment(db, target.assignment);
  }

  if ("class" in target) {
    return FINDERS.class(db, target.class);
  }

  if ("classSubject" in target) {
    return FINDERS.classSubject(db, target.classSubject);
  }

  if ("delivery" in target) {
    return FINDERS.delivery(db, target.delivery);
  }

  if ("enrollment" in target) {
    return FINDERS.enrollment(db, target.enrollment);
  }

  if ("person" in target) {
    return FINDERS.person(db, target.person);
  }

  if ("session" in target) {
    return FINDERS.session(db, target.session);
  }

  if ("slot" in target) {
    return FINDERS.slot(db, target.slot);
  }

  if ("wholeClass" in target) {
    return FINDERS.wholeClass(db, target.wholeClass);
  }

  return "work" in target ? FINDERS.work(db, target.work) : FINDERS.year(db, target.year);
}
