import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import {
  defineSchoolChange,
  defineSchoolList,
  defineSchoolRead,
  refuse,
} from "../access/define-school-capability";
import { letsStudentsIn } from "../access/grants";
import { getSchoolDay, openOn } from "../access/school-day";
import { type SchoolFacts } from "../access/school-facts";
import { deriveCode, derivePictures, makeKeyLink } from "./derive-key";
import { getSignInWay } from "./grade-way";
import { KEY_PICTURES } from "./key-pictures";
import {
  MOST_WRONG_TRIES,
  closeKeyConcern,
  listKeyStudents,
  numberStudents,
  toFirstName,
  toFullName,
} from "./key-students";
import { ensureKeys, listLiveKeys, stopKeys } from "./live-keys";

/** A practice space keeps no student, and nobody signs in until two people answer when one asks for help. */
function mustLetStudentsIn(school: SchoolFacts): void {
  if (!school.keepsRecords) {
    refuse("practiceSpace");
  }

  if (!letsStudentsIn(school)) {
    refuse("needsHelpers");
  }
}

/** What has to happen before this class's students can sign in, or `year` when theirs is over for good. */
function findMissing({ isClosed, school }: { isClosed: boolean; school: SchoolFacts }) {
  if (isClosed) {
    return "year" as const;
  }

  if (!school.keepsRecords) {
    return "records" as const;
  }

  return letsStudentsIn(school) ? null : ("helpers" as const);
}

/** How a class gets in, and who can't. Its code is here because the teacher writes it on the board. */
export const seeClassKeys = defineSchoolRead({
  area: "keys",
  input: z.strictObject({ classId: uuidSchema() }),
  name: "seeClassKeys",
  output: z.object({
    className: z.string(),
    code: z.string().nullable(),
    /** Null when nothing is missing for students to sign in. */
    missing: z.enum(["helpers", "records", "year"]).nullable(),
    school: z.object({
      color: z.string().nullable(),
      crestUrl: z.string().nullable(),
      id: z.string(),
      name: z.string(),
      place: z.string(),
    }),
    students: z.array(
      z.object({
        enrollmentId: z.string(),
        isLockedOut: z.boolean(),
        name: z.string(),
        number: z.number().nullable(),
        way: z.enum(["card", "pictures"]),
      }),
    ),
  }),
  run: async ({ db, now, school }, { classId }) => {
    const [schoolClass, codes, students] = [
      await db.schoolClass.findUniqueOrThrow({
        select: { name: true, year: { select: { state: true } } },
        where: { id: classId },
      }),
      await listLiveKeys({ db, kind: "classCode", now, owners: [{ classId }] }),
      await listKeyStudents({ classId, db, now, school }),
    ];

    const keys = await db.schoolKey.findMany({
      select: { enrollmentId: true, kind: true, stoppedAt: true, wrongTries: true },
      where: { enrollment: { classId }, kind: { in: ["card", "pictures"] } },
    });

    const [code] = codes;

    return {
      className: schoolClass.name,
      code: code ? deriveCode(code) : null,
      missing: findMissing({ isClosed: schoolClass.year.state === "closed", school }),
      school,
      students: students.map(({ gradeKey, id, number, person }) => {
        const way = getSignInWay({ gradeKey, school });
        const own = keys.filter(({ enrollmentId, kind }) => enrollmentId === id && kind === way);

        return {
          enrollmentId: id,
          isLockedOut:
            own.some(({ wrongTries }) => wrongTries >= MOST_WRONG_TRIES) &&
            own.every(({ stoppedAt }) => stoppedAt !== null),
          name: toFullName(person),
          number,
          way,
        };
      }),
    };
  },
  target: ({ classId }) => ({ class: classId }),
});

/** The class's code, made the first time, or a new one when the old one got out. */
export const openClassCode = defineSchoolChange({
  area: "keys",
  input: z.strictObject({ classId: uuidSchema(), isNew: z.boolean() }),
  name: "openClassCode",
  output: z.object({ code: z.string() }),
  run: async ({ db, now, school }, { classId, isNew }) => {
    mustLetStudentsIn(school);
    await numberStudents({ classId, db, now, school });

    if (isNew) {
      await stopKeys({ db, kind: "classCode", now, owner: { classId } });
    }

    const [key] = await ensureKeys({ db, kind: "classCode", now, owners: [{ classId }] });

    return key
      ? {
          after: { isNew },
          before: null,
          output: { code: deriveCode({ ...key, kind: "classCode" }) },
        }
      : refuse("notFound");
  },
  target: ({ classId }) => ({ class: classId }),
});

const cardSchema = z.object({
  code: z.string(),
  enrollmentId: z.string(),
  link: z.string(),
  name: z.string(),
  number: z.number().nullable(),
});

type CardStudent = Awaited<ReturnType<typeof listKeyStudents>>[number];

function toCard(
  { id, number, person }: Pick<CardStudent, "id" | "number" | "person">,
  key: { id: string },
): z.infer<typeof cardSchema> {
  const card = { id: key.id, kind: "card" as const };

  return {
    code: deriveCode(card),
    enrollmentId: id,
    link: makeKeyLink(card),
    name: toFirstName(person),
    number,
  };
}

/** A card for everyone in the class. The ones they have go on working, and come out the same. */
export const makeClassCards = defineSchoolChange({
  area: "keys",
  input: z.strictObject({ classId: uuidSchema() }),
  name: "makeClassCards",
  output: z.object({ cards: z.array(cardSchema) }),
  run: async ({ db, now, school }, { classId }) => {
    mustLetStudentsIn(school);
    const students = await numberStudents({ classId, db, now, school });
    const owners = students.map(({ id }) => ({ enrollmentId: id }));
    const keys = await ensureKeys({ db, kind: "card", now, owners });

    const cards = students.flatMap((student) => {
      const key = keys.find(({ owner }) => owner.enrollmentId === student.id);
      return key ? [toCard(student, key)] : [];
    });

    return { after: { cards: cards.length }, before: null, output: { cards } };
  },
  target: ({ classId }) => ({ class: classId }),
});

/** One child's card. Lost, the old one stops, and whoever holds it is out. */
export const openStudentCard = defineSchoolChange({
  alsoChanges: ["care"],
  area: "keys",
  input: z.strictObject({ enrollmentId: uuidSchema(), isLost: z.boolean() }),
  name: "openStudentCard",
  output: z.object({ card: cardSchema }),
  run: async ({ db, now, school, target }, { enrollmentId, isLost }) => {
    mustLetStudentsIn(school);

    if (isLost) {
      await stopKeys({ db, kind: "card", now, owner: { enrollmentId } });
    }

    const students = await numberStudents({ classId: target.classId ?? "", db, now, school });
    const student = students.find(({ id }) => id === enrollmentId);
    const [key] = await ensureKeys({ db, kind: "card", now, owners: [{ enrollmentId }] });

    if (!student || !key) {
      return refuse("notFound");
    }

    if (getSignInWay({ gradeKey: student.gradeKey, school }) === "card") {
      await closeKeyConcern({ db, enrollmentId, now });
    }

    return { after: { isLost }, before: null, output: { card: toCard(student, key) } };
  },
  target: ({ enrollmentId }) => ({ enrollment: enrollmentId }),
});

/** A child's pictures, for a teacher to show them. New ones take the old ones out. */
export const openStudentPictures = defineSchoolChange({
  alsoChanges: ["care"],
  area: "keys",
  input: z.strictObject({ enrollmentId: uuidSchema(), isNew: z.boolean() }),
  name: "openStudentPictures",
  output: z.object({ pictures: z.array(z.enum(KEY_PICTURES)) }),
  run: async ({ db, now, school }, { enrollmentId, isNew }) => {
    mustLetStudentsIn(school);

    if (isNew) {
      await stopKeys({ db, kind: "pictures", now, owner: { enrollmentId } });
    }

    const [key] = await ensureKeys({ db, kind: "pictures", now, owners: [{ enrollmentId }] });

    if (!key) {
      return refuse("notFound");
    }

    await closeKeyConcern({ db, enrollmentId, now });
    return { after: { isNew }, before: null, output: { pictures: derivePictures(key.id) } };
  },
  target: ({ enrollmentId }) => ({ enrollment: enrollmentId }),
});

const picturesSchema = z.array(z.enum(KEY_PICTURES));
const studentPicturesSchema = z.object({ enrollmentId: z.string(), pictures: picturesSchema });

/** Everyone's pictures at once, for the first day. Those who type their card's code aren't here. */
export const openClassPictures = defineSchoolChange({
  area: "keys",
  input: z.strictObject({ classId: uuidSchema() }),
  name: "openClassPictures",
  output: z.object({ students: z.array(studentPicturesSchema) }),
  run: async ({ db, now, school }, { classId }) => {
    mustLetStudentsIn(school);
    const students = await numberStudents({ classId, db, now, school });

    const owners = students
      .filter(({ gradeKey }) => getSignInWay({ gradeKey, school }) === "pictures")
      .map(({ id }) => ({ enrollmentId: id }));

    const keys = await ensureKeys({ db, kind: "pictures", now, owners });

    return {
      after: { students: keys.length },
      before: null,
      output: {
        students: keys.map(({ id, owner }) => ({
          enrollmentId: owner.enrollmentId ?? "",
          pictures: derivePictures(id),
        })),
      },
    };
  },
  target: ({ classId }) => ({ class: classId }),
});

/** A key of either kind that wrong tries stopped, with no other made since. */
const LOCKED_OUT = (["card", "pictures"] as const).map((kind) => ({
  keys: { none: { kind, stoppedAt: null }, some: { kind, wrongTries: { gte: MOST_WRONG_TRIES } } },
}));

/** More wrong tries than a class makes by itself in a day, so somebody may be guessing. */
const MANY_TRIES = 20;

/** Classes whose code saw too many wrong tries today, until a new code takes its place. */
function guessedAt({
  now,
  schools,
}: {
  now: Date;
  schools: readonly { id: string; timeZone: string }[];
}) {
  const tried = {
    OR: schools.map(({ id, timeZone }) => ({
      schoolId: id,
      triedOn: getSchoolDay({ now, timeZone }),
    })),
    kind: "classCode" as const,
    wrongTries: { gte: MANY_TRIES },
  };

  return {
    OR: [
      { keys: { some: { ...tried, stoppedAt: null } } },
      { keys: { none: { kind: "classCode" as const, stoppedAt: null }, some: tried } },
    ],
  };
}

/** Who tried too many times and can't get in, and where somebody may be guessing, in every class this person has. */
export const listLockedOut = defineSchoolList({
  area: "keys",
  from: () => "everySchool",
  input: z.strictObject({}),
  name: "listLockedOut",
  output: z.object({
    guessedAt: z.array(z.object({ classId: z.string(), className: z.string() })),
    students: z.array(
      z.object({
        classId: z.string(),
        className: z.string(),
        enrollmentId: z.string(),
        name: z.string(),
        schoolId: z.string(),
      }),
    ),
  }),
  run: async ({ now, reach, schools }) => {
    const classes = await reach.schoolClass.findMany({
      orderBy: { name: "asc" },
      select: { id: true, name: true },
      where: guessedAt({ now, schools }),
    });

    const enrollments = await reach.enrollment.findMany({
      include: {
        person: { select: { calledName: true, familyName: true, givenName: true } },
        schoolClass: { select: { name: true } },
      },
      orderBy: { person: { searchName: "asc" } },
      where: { AND: [openOn({ now, schools }), { OR: LOCKED_OUT }] },
    });

    return {
      guessedAt: classes.map(({ id, name }) => ({ classId: id, className: name })),
      students: enrollments.map(({ classId, id, person, schoolClass, schoolId }) => ({
        classId,
        className: schoolClass.name,
        enrollmentId: id,
        name: toFullName(person),
        schoolId,
      })),
    };
  },
});
