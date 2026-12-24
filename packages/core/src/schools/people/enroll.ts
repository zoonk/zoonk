import "server-only";
import { refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";

/** The class's first number nobody has now, for their card and their way in. */
async function findNumber(db: SchoolsDb, classId: string): Promise<number> {
  const open = await db.enrollment.findMany({
    select: { number: true },
    where: { classId, endsOn: null, number: { not: null } },
  });

  const taken = new Set(open.map(({ number }) => number));
  const free = Array.from({ length: taken.size + 1 }, (_, index) => index + 1);
  return free.find((number) => !taken.has(number)) ?? taken.size + 1;
}

/** Puts a student in a class from a day on. Two of these for one class wait for each other. */
export async function enroll({
  classId,
  db,
  personId,
  startsOn,
}: {
  classId: string;
  db: SchoolsDb;
  personId: string;
  startsOn: Date;
}): Promise<{ id: string }> {
  await db.$queryRaw`SELECT 1 FROM school_classes WHERE id = ${classId}::uuid FOR UPDATE`;

  const into = await db.schoolClass.findUnique({
    include: { year: { select: { endsOn: true, state: true } } },
    where: { id: classId },
  });

  if (!into) {
    return refuse("noClass");
  }

  if (into.year.state === "closed" || startsOn > into.year.endsOn) {
    return refuse("closedYear");
  }

  const [gradeKey = ""] = into.gradeKeys;

  return db.enrollment.create({
    data: { classId, gradeKey, number: await findNumber(db, classId), personId, startsOn },
    select: { id: true },
  });
}

const ANYTHING = { some: {} };

/** Whether anyone wrote something about this student in this class, which a correction must not lose. */
export async function isEnrollmentUsed(db: SchoolsDb, enrollmentId: string): Promise<boolean> {
  const used = await db.enrollment.findFirst({
    select: { id: true },
    where: {
      OR: [
        { absentMarks: ANYTHING },
        { marks: ANYTHING },
        { results: ANYTHING },
        { works: ANYTHING },
      ],
      id: enrollmentId,
    },
  });

  if (used) {
    return true;
  }

  const rolls = await db.attendanceRoll.count({ where: { expected: { has: enrollmentId } } });
  return rolls > 0;
}

type Ended = { classId: string; id: string; number: number | null };

/** Ended ones go on as if they never had. One whose number somebody got since gets it back by hand. */
export async function openAgain(db: SchoolsDb, ended: readonly Ended[]): Promise<void> {
  for (const { classId, id, number } of ended) {
    const taken =
      number === null
        ? 0
        : // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
          await db.enrollment.count({ where: { classId, endsOn: null, number } });

    // oxlint-disable-next-line no-await-in-loop -- The same connection.
    await db.enrollment.update({
      data: { endsOn: null, whyEnded: null, ...(taken > 0 && { number: null }) },
      where: { id },
    });
  }
}
