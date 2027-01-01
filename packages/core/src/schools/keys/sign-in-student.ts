import "server-only";
import { eq, foundRow, sql, tables } from "@zoonk/db";
import { getIsoDay } from "@zoonk/utils/calendar-day";
import { type SchoolsDb } from "../access/in-schools";
import { letsInOn } from "../access/lets-in";
import { type SchoolFacts } from "../access/school-facts";
import { workInSchool } from "../access/work-in-school";
import { writeSchoolHistory } from "../history/write-history";
import { type StartedSchoolSession, startStudentSession } from "../sessions/start-school-session";
import { deriveCode, derivePictures, isSame } from "./derive-key";
import { findDoor } from "./find-door";
import { findKeyByCode, findKeyByLink } from "./find-key";
import { type SignInWay, getSignInWay } from "./grade-way";
import { readTypedCode } from "./key-code";
import { MOST_WRONG_TRIES } from "./key-students";
import { listLiveKeys } from "./live-keys";

/**
 * Wrong tries a whole class may make in a day before its code stops, whoever makes them. Five for each child
 * is all that someone who found the code would otherwise need.
 */
const CLASS_TRIES_A_DAY = 60;

export type SignInClass = {
  code: string;
  /** Somebody in it gets in with an email of their own, and nobody hears who. */
  hasEmails: boolean;
  /** Each number in the class and how that child goes on. Never a name: a code gets out. */
  numbers: { number: number; way: SignInWay }[];
  name: string;
  school: { color: string | null; crestUrl: string | null; name: string };
};

type FoundClass = { classId: string; keyId: string; schoolId: string };

async function findClass(code: string): Promise<FoundClass | null> {
  const key = await findKeyByCode({ code, kind: "classCode" });

  return key?.classId && !key.stoppedAt
    ? { classId: key.classId, keyId: key.id, schoolId: key.schoolId }
    : null;
}

function listStudents({
  classId,
  db,
  now,
  number,
  school,
}: {
  classId: string;
  db: SchoolsDb;
  now: Date;
  number?: number;
  school: SchoolFacts;
}) {
  return db.query.enrollments.findMany({
    columns: { gradeKey: true, id: true, number: true, personId: true },
    orderBy: { number: "asc" },
    where: {
      ...letsInOn({ now, schools: [school] }),
      classId,
      number: number ?? { isNotNull: true },
    },
  });
}

/** What a class's code opens: whose class it is and its numbers. Null for a code that opens nothing. */
export async function findSignInClass(code: string): Promise<SignInClass | "schoolLeft" | null> {
  const found = await findClass(code);

  if (!found) {
    return null;
  }

  return workInSchool(found.schoolId, async ({ db, school }) => {
    const { classId } = found;
    const now = new Date();
    const door = await findDoor({ classId, db, now, school });

    if (door !== "open") {
      return door === "schoolLeft" ? door : null;
    }

    const { name } = foundRow(
      await db.query.schoolClasses.findFirst({ columns: { name: true }, where: { id: classId } }),
    );

    const students = await listStudents({ classId, db, now, school });

    // Its year is over for good, or everyone left.
    if (students.length === 0) {
      return null;
    }

    const ids = students.map(({ personId }) => personId);

    // Written on a record that turned out to be somebody's second one, it lets in the one they're kept under.
    const emails = await db.query.studentEmails.findFirst({
      columns: { id: true },
      where: { person: { OR: [{ id: { in: ids } }, { mergedIntoId: { in: ids } }] } },
    });

    return {
      code: readTypedCode(code),
      hasEmails: emails !== undefined,
      name,
      numbers: students.flatMap(({ gradeKey, number }) =>
        number === null ? [] : [{ number, way: getSignInWay({ gradeKey, school }) }],
      ),
      school: { color: school.color, crestUrl: school.crestUrl, name: school.name },
    };
  });
}

/** Holds a child's key while it's compared, so tries sent together are still one by one. */
async function holdLiveKey(db: SchoolsDb, keyId: string): Promise<boolean> {
  const { rows } = await db.execute<object>(sql`
    SELECT 1 FROM school_keys WHERE id = ${keyId}::uuid AND stopped_at IS NULL FOR UPDATE`);

  return rows.length > 0;
}

/**
 * How many wrong tries this makes today. Getting in takes none of them back, or whoever guesses would go on
 * between a child's own sign-ins. Another day starts again.
 */
async function countWrongTry({
  db,
  keyId,
  today,
}: {
  db: SchoolsDb;
  keyId: string;
  today: string;
}): Promise<number> {
  const [row] = (
    await db.execute<{ tries: number }>(sql`
    UPDATE school_keys
    SET wrong_tries = CASE WHEN tried_on = ${today}::date THEN wrong_tries + 1 ELSE 1 END, tried_on = ${today}::date
    WHERE id = ${keyId}::uuid
    RETURNING wrong_tries AS tries`)
  ).rows;

  return row?.tries ?? 0;
}

async function stopForTries({
  classId,
  db,
  keyId,
  personId,
  schoolId,
}: {
  classId: string;
  db: SchoolsDb;
  keyId: string;
  personId: string | null;
  schoolId: string;
}): Promise<void> {
  await db
    .update(tables.schoolKeys)
    .set({ stoppedAt: new Date() })
    .where(eq(tables.schoolKeys.id, keyId));

  await writeSchoolHistory({
    db,
    entry: {
      action: "change",
      actor: null,
      after: { stopped: true },
      area: "keys",
      before: null,
      capability: personId ? "stopStudentKey" : "stopClassCode",
      target: {
        classId,
        classSubjectId: null,
        forEnrollmentIds: [],
        forGradeKey: null,
        id: keyId,
        message: null,
        ownerId: null,
        personId,
        schoolId,
        thereIds: null,
      },
    },
  });
}

type Tried =
  | { keyId: string; personId: string; status: "right"; way: SignInWay }
  | { status: "notFound" | "schoolLeft" | "stopped" | "wrong" };

/** One child's pictures, or the code on their card, against that child's own key. A wrong one is the class's too. */
async function tryKey({
  found: { classId, keyId: classKeyId, schoolId },
  given,
  number,
}: {
  found: FoundClass;
  given: string;
  number: number;
}): Promise<Tried | null> {
  return workInSchool(schoolId, async ({ db, school }): Promise<Tried> => {
    const now = new Date();

    const door = await findDoor({ classId, db, now, school });

    if (door !== "open") {
      return { status: door === "schoolLeft" ? door : "notFound" };
    }

    const [student] = await listStudents({ classId, db, now, number, school });

    if (!student) {
      return { status: "notFound" };
    }

    const kind = getSignInWay({ gradeKey: student.gradeKey, school });
    const [key] = await listLiveKeys({ db, kind, now, owners: [{ enrollmentId: student.id }] });

    if (!key || !(await holdLiveKey(db, key.id))) {
      return { status: "stopped" };
    }

    const expected = kind === "card" ? deriveCode(key) : derivePictures(key.id).join(" ");

    if (isSame(expected, kind === "card" ? readTypedCode(given) : given)) {
      return { keyId: key.id, personId: student.personId, status: "right", way: kind };
    }

    const today = getIsoDay({ now, timeZone: school.timeZone });
    const tries = await countWrongTry({ db, keyId: key.id, today });
    const isOver = tries >= MOST_WRONG_TRIES;

    if (isOver) {
      await stopForTries({ classId, db, keyId: key.id, personId: student.personId, schoolId });
    }

    // Always the class's row after the child's, so two tries never hold what the other waits for.
    if ((await countWrongTry({ db, keyId: classKeyId, today })) === CLASS_TRIES_A_DAY) {
      await stopForTries({ classId, db, keyId: classKeyId, personId: null, schoolId });
    }

    return { status: isOver ? "stopped" : "wrong" };
  });
}

/** `stopped`: only their teacher can let them in now. */
export type StudentSignIn =
  | StartedSchoolSession
  | { status: "askDevice" | "schoolLeft" | "stopped" | "wrong" };

/**
 * Whose device it is decides how long they stay in. A child who taps pictures is always on a shared one. An
 * older student is asked, once their card was right, on a device that doesn't know the class yet.
 */
type WhoseDevice = { isSharedDevice: boolean | null };

function mustAskDevice({ isSharedDevice, way }: WhoseDevice & { way: SignInWay }): boolean {
  return isSharedDevice === null && way === "card";
}

function isShared({ isSharedDevice, way }: WhoseDevice & { way: SignInWay }): boolean {
  return way === "pictures" || (isSharedDevice ?? true);
}

/** With the class's code, the child's number, and then their pictures or what's on their card. */
export async function signInWithNumber({
  classCode,
  given,
  isSharedDevice,
  number,
}: WhoseDevice & {
  classCode: string;
  /** Pictures by name with a space between, in the order they were tapped. */
  given: string;
  number: number;
}): Promise<StudentSignIn> {
  const found = await findClass(classCode);
  const tried = found && (await tryKey({ found, given, number }));

  if (!found || !tried) {
    return { status: "notFound" };
  }

  if (tried.status !== "right") {
    return { status: tried.status };
  }

  const { keyId, personId, way } = tried;

  return mustAskDevice({ isSharedDevice, way })
    ? { status: "askDevice" }
    : startStudentSession({
        isSharedDevice: isShared({ isSharedDevice, way }),
        keyId,
        personId,
        schoolId: found.schoolId,
      });
}

/** What the square on a card opens, or null for one that's lost, replaced or made up. */
async function findCard(link: string) {
  const key = await findKeyByLink({ kind: "card", link });

  return key?.enrollmentId && !key.stoppedAt
    ? { enrollmentId: key.enrollmentId, keyId: key.id, schoolId: key.schoolId }
    : null;
}

export type CardSignIn = {
  /** The class this device can remember, when the class has a code. */
  classCode: string | null;
  session: StudentSignIn;
};

export async function signInWithCard({
  isSharedDevice,
  link,
}: WhoseDevice & { link: string }): Promise<CardSignIn> {
  const card = await findCard(link);

  const read =
    card &&
    (await workInSchool(card.schoolId, async ({ db, school }) => {
      const now = new Date();

      const place = await db.query.enrollments.findFirst({
        columns: { classId: true },
        where: { id: card.enrollmentId },
      });

      if (place && (await findDoor({ ...place, db, now, school })) === "schoolLeft") {
        return "schoolLeft" as const;
      }

      // A card of last year's, or of the class they left, in a drawer or on a street, isn't this child's.
      const enrollment = await db.query.enrollments.findFirst({
        columns: { classId: true, gradeKey: true, personId: true },
        where: { ...letsInOn({ now, schools: [school] }), id: card.enrollmentId },
      });

      if (!enrollment) {
        return null;
      }

      const { classId, gradeKey, personId } = enrollment;
      const [code] = await listLiveKeys({ db, kind: "classCode", now, owners: [{ classId }] });

      return {
        classCode: code ? deriveCode(code) : null,
        personId,
        way: getSignInWay({ gradeKey, school }),
      };
    }));

  if (!card || !read) {
    return { classCode: null, session: { status: "notFound" } };
  }

  if (read === "schoolLeft") {
    return { classCode: null, session: { status: read } };
  }

  const { keyId, schoolId } = card;
  const { classCode, personId, way } = read;

  return {
    classCode,
    session: mustAskDevice({ isSharedDevice, way })
      ? { status: "askDevice" }
      : await startStudentSession({
          isSharedDevice: isShared({ isSharedDevice, way }),
          keyId,
          personId,
          schoolId,
        }),
  };
}
