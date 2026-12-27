import "server-only";
import { showsMarks } from "../messages/message-asks";
import { type SchoolsDb } from "./in-schools";
import { openOnDay } from "./school-day";

/** What a capability is about. The runner finds its school, its class and its person from it. */
export type SchoolTarget =
  | { assignment: string }
  | { class: string }
  | { classSubject: string }
  | { delivery: string }
  | { enrollment: string }
  /** What someone does for themselves at the school they work at, whatever their role reaches there. */
  | { ownAt: string }
  /** The same for whoever has the whole of it, such as a town's office: never one of the schools inside. */
  | { officeOf: string }
  | { person: string }
  /** A student for whoever has the whole school, and not for each of their teachers. */
  | { personOfSchool: string }
  /** A test many classes take, which is only its own office's: a town's never changes one of a school's. */
  | { round: string }
  | { roundTest: string }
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
  /** The one grade a given work is for, in a class that may have several. */
  forGradeKey: string | null;
  id: string;
  /** About whoever is asking and nobody else. */
  isOwn?: true;
  /** Not for whoever has only the child's class, or only the child. */
  isWholeSchool?: true;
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
  /** Who was in the class then, when it's about one day of it: that day is theirs, wherever they went since. */
  thereIds: string[] | null;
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
  forGradeKey: null,
  message: null,
  ownerId: null,
  personId: null,
  thereIds: null,
};

const FINDERS: Record<
  Exclude<TargetKind, "officeOf" | "ownAt" | "school">,
  (db: SchoolsDb, id: string) => Promise<FoundTarget | null>
> = {
  assignment: async (db, id) => {
    const row = await db.query.assignments.findFirst({
      columns: {
        classId: true,
        classSubjectId: true,
        enrollmentIds: true,
        gradeKey: true,
        id: true,
        schoolId: true,
      },
      where: { id },
    });

    if (!row) {
      return null;
    }

    const { enrollmentIds, gradeKey, ...found } = row;
    return { ...NOTHING, ...found, forEnrollmentIds: enrollmentIds, forGradeKey: gradeKey };
  },
  class: async (db, id) => {
    const row = await db.query.schoolClasses.findFirst({
      columns: { id: true, schoolId: true },
      where: { id },
    });

    return row ? { ...NOTHING, ...row, classId: row.id } : null;
  },
  classSubject: async (db, id) => {
    const row = await db.query.classSubjects.findFirst({
      columns: { classId: true, id: true, schoolId: true },
      where: { id },
    });

    return row ? { ...NOTHING, ...row, classSubjectId: row.id } : null;
  },
  delivery: async (db, id) => {
    const row = await db.query.messageDeliveries.findFirst({
      columns: { childIds: true, id: true, personId: true, schoolId: true },
      where: { id },
      with: {
        message: { columns: { aboutId: true, asks: true, senderId: true, undoUntil: true } },
      },
    });

    return row
      ? {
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
      : null;
  },
  enrollment: async (db, id) => {
    const row = await db.query.enrollments.findFirst({
      columns: { classId: true, id: true, personId: true, schoolId: true },
      where: { id },
    });

    return row ? { ...NOTHING, ...row } : null;
  },
  person: async (db, id) => {
    const row = await db.query.schoolPeople.findFirst({
      columns: { id: true, schoolId: true },
      where: { id },
    });

    return row ? { ...NOTHING, ...row, personId: row.id } : null;
  },
  personOfSchool: async (db, id) => {
    const found = await FINDERS.person(db, id);
    return found && { ...found, isWholeSchool: true };
  },
  round: async (db, id) =>
    toOfficeOwn(
      await db.query.testRounds.findFirst({ columns: { id: true, schoolId: true }, where: { id } }),
    ),
  roundTest: async (db, id) =>
    toOfficeOwn(
      await db.query.roundTests.findFirst({ columns: { id: true, schoolId: true }, where: { id } }),
    ),
  session: async (db, id) => {
    const row = await db.query.classSessions.findFirst({
      columns: { day: true, id: true, schoolId: true },
      where: { id },
      with: { classSubject: { columns: { classId: true, id: true } } },
    });

    if (!row) {
      return null;
    }

    const { classId, id: classSubjectId } = row.classSubject;

    const there = await db.query.enrollments.findMany({
      columns: { personId: true },
      where: { AND: [openOnDay(row.day)], classId },
    });

    return {
      ...NOTHING,
      classId,
      classSubjectId,
      id: row.id,
      schoolId: row.schoolId,
      thereIds: there.map(({ personId }) => personId),
    };
  },
  slot: async (db, id) => {
    const row = await db.query.meetingSlots.findFirst({
      columns: { id: true, schoolId: true, teacherId: true },
      where: { id },
    });

    return row ? { ...NOTHING, id: row.id, ownerId: row.teacherId, schoolId: row.schoolId } : null;
  },
  wholeClass: async (db, id) => {
    const found = await FINDERS.class(db, id);
    // No subject has a class's id, so nobody who's there for one subject reaches it.
    return found && { ...found, classSubjectId: found.id };
  },
  work: async (db, id) => {
    const row = await db.query.works.findFirst({
      columns: { classId: true, id: true, personId: true, schoolId: true },
      where: { id },
      with: { assignment: { columns: { classSubjectId: true } } },
    });

    return row
      ? {
          ...NOTHING,
          classId: row.classId,
          classSubjectId: row.assignment.classSubjectId,
          id: row.id,
          personId: row.personId,
          schoolId: row.schoolId,
        }
      : null;
  },
  year: async (db, id) => {
    const row = await db.query.schoolYears.findFirst({
      columns: { id: true, schoolId: true },
      where: { id },
    });

    return row ? { ...NOTHING, ...row } : null;
  },
};

export function toSchoolTarget(schoolId: string): FoundTarget {
  return { ...NOTHING, id: schoolId, schoolId };
}

/** About what the whole of a school or a town does itself, for whoever has all of it. */
function toOfficeTarget(schoolId: string): FoundTarget {
  return { ...toSchoolTarget(schoolId), isOwn: true, isWholeSchool: true };
}

/** Something only the office that made it reaches. */
function toOfficeOwn(row: { id: string; schoolId: string } | undefined): FoundTarget | null {
  return row ? { ...toOfficeTarget(row.schoolId), id: row.id } : null;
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

/** What's said of a school itself, which needs no row. */
function toPlaceTarget(target: SchoolTarget): FoundTarget | null {
  if ("school" in target) {
    return toSchoolTarget(target.school);
  }

  if ("ownAt" in target) {
    return { ...toSchoolTarget(target.ownAt), isOwn: true };
  }

  return "officeOf" in target ? toOfficeTarget(target.officeOf) : null;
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
  const place = toPlaceTarget(target);

  if (place) {
    return schoolIds.includes(place.schoolId) ? place : null;
  }

  if ("round" in target) {
    return FINDERS.round(db, target.round);
  }

  if ("roundTest" in target) {
    return FINDERS.roundTest(db, target.roundTest);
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

  if ("personOfSchool" in target) {
    return FINDERS.personOfSchool(db, target.personOfSchool);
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

  if ("work" in target) {
    return FINDERS.work(db, target.work);
  }

  return "year" in target ? FINDERS.year(db, target.year) : null;
}
