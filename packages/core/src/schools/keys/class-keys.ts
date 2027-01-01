import { foundRow } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, defineSchoolRead, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { isOldEnoughToGetIn, letsStudentsIn } from "../access/lets-in";
import { type SchoolFacts } from "../access/school-facts";
import { readAgeAlone } from "../alone/open-admission";
import { getFirstName, getFullName } from "../day/shown-name";
import { schoolMarkSchema } from "../schools/school-mark";
import { deriveCode, derivePictures, makeKeyLink } from "./derive-key";
import { getSignInWay } from "./grade-way";
import { KEY_PICTURES } from "./key-pictures";
import { MOST_WRONG_TRIES, listKeyStudents, numberStudents } from "./key-students";
import { ensureKeys, letBackIn, listLiveKeys, stopKeys } from "./live-keys";

type Asking = { classId: string; db: SchoolsDb; now: Date; school: SchoolFacts };

const readGrades = ({ classId, db }: Pick<Asking, "classId" | "db">) =>
  db.query.schoolClasses
    .findFirst({ columns: { gradeKeys: true }, where: { id: classId } })
    .then(foundRow);

/**
 * A practice space keeps no student, and nobody signs in until two people answer when one asks for help. A teacher
 * alone brings in only a class whose every grade is old enough.
 */
export async function mustLetStudentsIn({ classId, db, now, school }: Asking): Promise<void> {
  if (!school.keepsRecords && !school.admitsStudents) {
    refuse("practiceSpace");
  }

  if (!(await letsStudentsIn({ db, now, school }))) {
    refuse("needsHelpers");
  }

  if (!isOldEnoughToGetIn({ ...(await readGrades({ classId, db })), school })) {
    refuse("tooYoung");
  }
}

/** Everyone in a class whose students may sign in, each with a number. */
async function numberWhoGetsIn(asked: Parameters<typeof numberStudents>[0]) {
  await mustLetStudentsIn(asked);
  return numberStudents(asked);
}

/** The class's code, made if it has none. It's asked before anything a card says, so every card has it too. */
async function openCode({
  classId,
  db,
  now,
}: Pick<Parameters<typeof ensureKeys>[0], "db" | "now"> & { classId: string }): Promise<string> {
  const [key] = await ensureKeys({ db, kind: "classCode", now, owners: [{ classId }] });
  return key ? deriveCode({ ...key, kind: "classCode" }) : refuse("notFound");
}

const MISSING = ["age", "ask", "helpers", "records", "school", "year"] as const;

/**
 * What has to happen before this class's students can sign in, or `year` when theirs is over for good. A teacher alone
 * asks our team (`ask`), and then only a class that's old enough gets in (`age`).
 */
async function findMissing({
  gradeKeys,
  isClosed,
  ...asking
}: Omit<Asking, "classId"> & { gradeKeys: readonly string[]; isClosed: boolean }): Promise<
  (typeof MISSING)[number] | null
> {
  const { school } = asking;

  if (isClosed) {
    return "year";
  }

  if (await letsStudentsIn(asking)) {
    return isOldEnoughToGetIn({ gradeKeys, school }) ? null : "age";
  }

  if (school.kind === "solo") {
    // Nobody is sent to ask for what asking wouldn't open.
    if (readAgeAlone(school) === null) {
      return "school";
    }

    const asked = { ...school, admitsStudents: true };
    return isOldEnoughToGetIn({ gradeKeys, school: asked }) ? "ask" : "age";
  }

  return school.keepsRecords ? "helpers" : "records";
}

const keyStudentSchema = z.object({
  /** Their own, for whoever may see how to reach them. */
  emails: z.array(z.string()),
  enrollmentId: z.string(),
  hasEmail: z.boolean(),
  isLockedOut: z.boolean(),
  name: z.string(),
  number: z.number().nullable(),
  personId: z.string(),
  way: z.enum(["card", "pictures"]),
});

/** How a class gets in, and who can't. Its code is here because the teacher writes it on the board. */
export const seeClassKeys = defineSchoolRead({
  area: "keys",
  input: z.strictObject({ classId: uuidSchema() }),
  name: "seeClassKeys",
  output: z.object({
    /** Whether they may write a student's own email, which is done on that student's page. */
    addsEmails: z.boolean(),
    className: z.string(),
    code: z.string().nullable(),
    /** Null when nothing is missing for students to sign in. */
    missing: z.enum(MISSING).nullable(),
    school: schoolMarkSchema,
    students: z.array(keyStudentSchema),
  }),
  run: async ({ db, may, now, school }, { classId }) => {
    const [schoolClass, codes, students] = [
      foundRow(
        await db.query.schoolClasses.findFirst({
          columns: { gradeKeys: true, name: true },
          where: { id: classId },
          with: { year: { columns: { state: true } } },
        }),
      ),
      await listLiveKeys({ db, kind: "classCode", now, owners: [{ classId }] }),
      await listKeyStudents({ classId, db, now, school }),
    ];

    const keys = await db.query.schoolKeys.findMany({
      columns: { enrollmentId: true, kind: true, stoppedAt: true, wrongTries: true },
      where: { enrollment: { classId }, kind: { in: ["card", "pictures"] } },
    });

    const [code] = codes;
    const seesContacts = may("see", "contacts");

    return {
      addsEmails: may("change", "contacts") && may("change", "people"),
      className: schoolClass.name,
      code: code ? deriveCode(code) : null,
      missing: await findMissing({
        db,
        gradeKeys: schoolClass.gradeKeys,
        isClosed: schoolClass.year.state === "closed",
        now,
        school,
      }),
      school,
      students: students.map(({ emails, gradeKey, id, number, person, personId }) => {
        const way = getSignInWay({ gradeKey, school });
        const own = keys.filter(({ enrollmentId, kind }) => enrollmentId === id && kind === way);

        return {
          emails: seesContacts ? emails.map(({ address }) => address) : [],
          enrollmentId: id,
          hasEmail: emails.length > 0,
          isLockedOut:
            own.some(({ wrongTries }) => wrongTries >= MOST_WRONG_TRIES) &&
            own.every(({ stoppedAt }) => stoppedAt !== null),
          name: getFullName(person),
          number,
          personId,
          way,
        };
      }),
    };
  },
  target: ({ classId }) => ({ class: classId }),
});

/**
 * The class's code, made the first time, or a new one when the old one got out. Whoever guessed with the old
 * one can't with this one, so everyone they kept out is back in.
 */
export const openClassCode = defineSchoolChange({
  area: "keys",
  input: z.strictObject({ classId: uuidSchema(), isNew: z.boolean() }),
  name: "openClassCode",
  output: z.object({ code: z.string() }),
  run: async ({ db, now, school }, { classId, isNew }) => {
    await numberWhoGetsIn({ classId, db, now, school });

    const owner = { classId };
    const live = await listLiveKeys({ db, kind: "classCode", now, owners: [owner] });

    if (isNew || live.length === 0) {
      await stopKeys({ db, kind: "classCode", now, owner });
      await letBackIn({ db, enrollment: { classId } });
    }

    return {
      after: { isNew },
      before: null,
      output: { code: await openCode({ classId, db, now }) },
    };
  },
  target: ({ classId }) => ({ class: classId }),
});

const cardSchema = z
  .object({
    code: z.string(),
    enrollmentId: z.string(),
    link: z.string(),
    name: z.string(),
    number: z.number().nullable(),
  })
  .meta({ id: "StudentCard" });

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
    name: getFirstName(person),
    number,
  };
}

/** A card for everyone in the class. The ones they have go on working, and come out the same. */
export const makeClassCards = defineSchoolChange({
  area: "keys",
  input: z.strictObject({ classId: uuidSchema() }),
  name: "makeClassCards",
  output: z.object({ cards: z.array(cardSchema), classCode: z.string() }),
  run: async ({ db, now, school }, { classId }) => {
    const students = await numberWhoGetsIn({ classId, db, now, school });
    const classCode = await openCode({ classId, db, now });
    const owners = students.map(({ id }) => ({ enrollmentId: id }));
    const keys = await ensureKeys({ db, kind: "card", now, owners });

    const cards = students.flatMap((student) => {
      const key = keys.find(({ owner }) => owner.enrollmentId === student.id);
      return key ? [toCard(student, key)] : [];
    });

    return { after: { cards: cards.length }, before: null, output: { cards, classCode } };
  },
  target: ({ classId }) => ({ class: classId }),
});

/** One child's card. Lost, the old one stops, and whoever holds it is out. */
export const openStudentCard = defineSchoolChange({
  area: "keys",
  input: z.strictObject({ enrollmentId: uuidSchema(), isLost: z.boolean() }),
  name: "openStudentCard",
  output: z.object({ card: cardSchema, classCode: z.string() }),
  run: async ({ db, now, school, target }, { enrollmentId, isLost }) => {
    const classId = target.classId ?? refuse("notFound");
    await mustLetStudentsIn({ classId, db, now, school });
    const classCode = await openCode({ classId, db, now });

    if (isLost) {
      await stopKeys({ db, kind: "card", now, owner: { enrollmentId } });
    }

    const students = await numberStudents({ classId, db, now, school });
    const student = students.find(({ id }) => id === enrollmentId);
    const [key] = await ensureKeys({ db, kind: "card", now, owners: [{ enrollmentId }] });

    return student && key
      ? { after: { isLost }, before: null, output: { card: toCard(student, key), classCode } }
      : refuse("notFound");
  },
  target: ({ enrollmentId }) => ({ enrollment: enrollmentId }),
});

/** A child's pictures, for a teacher to show them. New ones take the old ones out. */
export const openStudentPictures = defineSchoolChange({
  area: "keys",
  input: z.strictObject({ enrollmentId: uuidSchema(), isNew: z.boolean() }),
  name: "openStudentPictures",
  output: z.object({ pictures: z.array(z.enum(KEY_PICTURES)) }),
  run: async ({ db, now, school, target }, { enrollmentId, isNew }) => {
    const classId = target.classId ?? refuse("notFound");
    await mustLetStudentsIn({ classId, db, now, school });

    if (isNew) {
      await stopKeys({ db, kind: "pictures", now, owner: { enrollmentId } });
    }

    const [key] = await ensureKeys({ db, kind: "pictures", now, owners: [{ enrollmentId }] });

    return key
      ? { after: { isNew }, before: null, output: { pictures: derivePictures(key.id) } }
      : refuse("notFound");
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
    const students = await numberWhoGetsIn({ classId, db, now, school });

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
