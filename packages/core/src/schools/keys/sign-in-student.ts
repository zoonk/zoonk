import "server-only";
import { letsStudentsIn } from "../access/grants";
import { type SchoolsDb } from "../access/in-schools";
import { openOn } from "../access/school-day";
import { type SchoolFacts } from "../access/school-facts";
import { workInSchool } from "../access/work-in-school";
import { writeSchoolHistory } from "../history/write-history";
import { type StartedSchoolSession, startStudentSession } from "../sessions/start-school-session";
import { deriveCode, derivePictures, isSame } from "./derive-key";
import { findKeyByCode, findKeyByLink } from "./find-key";
import { type SignInWay, getSignInWay } from "./grade-way";
import { readTypedCode } from "./key-code";
import { KEY_STOPPED, MOST_WRONG_TRIES } from "./key-students";
import { listLiveKeys } from "./live-keys";

/**
 * Wrong tries in a row by a whole class, whoever made them, before its code stops. Someone who found the
 * code would otherwise get five tries at each child.
 */
const MOST_CLASS_TRIES = 20;

export type SignInClass = {
  code: string;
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
  return db.enrollment.findMany({
    orderBy: { number: "asc" },
    select: { gradeKey: true, id: true, number: true, personId: true },
    where: { AND: openOn({ now, schools: [school] }), classId, number: number ?? { not: null } },
  });
}

/** What a class's code opens: whose class it is and its numbers. Null for a code that opens nothing. */
export async function findSignInClass(code: string): Promise<SignInClass | null> {
  const found = await findClass(code);

  if (!found) {
    return null;
  }

  return workInSchool(found.schoolId, async ({ db, school }) => {
    if (!letsStudentsIn(school)) {
      return null;
    }

    const { classId } = found;

    const { name } = await db.schoolClass.findUniqueOrThrow({
      select: { name: true },
      where: { id: classId },
    });

    const students = await listStudents({ classId, db, now: new Date(), school });

    return {
      code: readTypedCode(code),
      name,
      numbers: students.flatMap(({ gradeKey, number }) =>
        number === null ? [] : [{ number, way: getSignInWay({ gradeKey, school }) }],
      ),
      school: { color: school.color, crestUrl: school.crestUrl, name: school.name },
    };
  });
}

/** Counted before it's compared, and the row stays held, so tries sent together are still one by one. */
async function countTry(db: SchoolsDb, keyId: string): Promise<number | null> {
  const [row] = await db.$queryRaw<{ tries: number }[]>`
    UPDATE school_keys SET wrong_tries = wrong_tries + 1 WHERE id = ${keyId}::uuid AND stopped_at IS NULL
    RETURNING wrong_tries AS tries`;

  return row?.tries ?? null;
}

async function clearTries(db: SchoolsDb, keyIds: readonly string[]): Promise<void> {
  await db.schoolKey.updateMany({
    data: { wrongTries: 0 },
    where: { id: { in: [...keyIds] }, wrongTries: { gt: 0 } },
  });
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
  await db.schoolKey.updateMany({ data: { stoppedAt: new Date() }, where: { id: keyId } });

  if (personId) {
    await db.concern.createMany({
      data: { personId, seen: { tries: MOST_WRONG_TRIES }, why: KEY_STOPPED },
      skipDuplicates: true,
    });
  }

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
        id: keyId,
        personId,
        recipientId: null,
        schoolId,
      },
    },
  });
}

type Tried =
  | { keyId: string; personId: string; status: "right" }
  | { status: "notFound" | "stopped" | "wrong" };

/** One child's pictures, or the code on their card, against that child's own key. */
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

    if (!letsStudentsIn(school)) {
      return { status: "notFound" };
    }

    const [student] = await listStudents({ classId, db, now, number, school });

    if (!student) {
      return { status: "notFound" };
    }

    const kind = getSignInWay({ gradeKey: student.gradeKey, school });
    const [key] = await listLiveKeys({ db, kind, now, owners: [{ enrollmentId: student.id }] });
    const tries = key && (await countTry(db, key.id));

    if (!key || !tries) {
      return { status: "stopped" };
    }

    const expected = kind === "card" ? deriveCode(key) : derivePictures(key.id).join(" ");

    if (isSame(expected, kind === "card" ? readTypedCode(given) : given)) {
      await clearTries(db, [key.id, classKeyId]);
      return { keyId: key.id, personId: student.personId, status: "right" };
    }

    const inClass = (await countTry(db, classKeyId)) ?? 0;

    if (inClass >= MOST_CLASS_TRIES) {
      await stopForTries({ classId, db, keyId: classKeyId, personId: null, schoolId });
    }

    if (tries < MOST_WRONG_TRIES) {
      return { status: "wrong" };
    }

    await stopForTries({ classId, db, keyId: key.id, personId: student.personId, schoolId });
    return { status: "stopped" };
  });
}

/** `stopped`: only their teacher can let them in now. */
export type StudentSignIn = StartedSchoolSession | { status: "stopped" | "wrong" };

/** With the class's code, the child's number, and then their pictures or what's on their card. */
export async function signInWithNumber({
  classCode,
  given,
  isSharedDevice,
  number,
}: {
  classCode: string;
  /** Pictures by name with a space between, in the order they were tapped. */
  given: string;
  isSharedDevice: boolean;
  number: number;
}): Promise<StudentSignIn> {
  const found = await findClass(classCode);
  const tried = found && (await tryKey({ found, given, number }));

  if (tried?.status !== "right") {
    return { status: tried?.status ?? "notFound" };
  }

  const { keyId, personId } = tried;
  return startStudentSession({ isSharedDevice, keyId, personId, schoolId: found?.schoolId ?? "" });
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
  session: StartedSchoolSession;
};

export async function signInWithCard({
  isSharedDevice,
  link,
}: {
  isSharedDevice: boolean;
  link: string;
}): Promise<CardSignIn> {
  const card = await findCard(link);

  const read =
    card &&
    (await workInSchool(card.schoolId, async ({ db }) => {
      const { classId, personId } = await db.enrollment.findUniqueOrThrow({
        select: { classId: true, personId: true },
        where: { id: card.enrollmentId },
      });

      const [code] = await listLiveKeys({
        db,
        kind: "classCode",
        now: new Date(),
        owners: [{ classId }],
      });

      return { classCode: code ? deriveCode(code) : null, personId };
    }));

  if (!card || !read) {
    return { classCode: null, session: { status: "notFound" } };
  }

  const { keyId, schoolId } = card;

  return {
    classCode: read.classCode,
    session: await startStudentSession({
      isSharedDevice,
      keyId,
      personId: read.personId,
      schoolId,
    }),
  };
}
