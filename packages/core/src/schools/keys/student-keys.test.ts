import { randomUUID } from "node:crypto";
import { type Filter, db, eq, foundRow, matching, tables } from "@zoonk/db";
import { getIsoDay } from "@zoonk/utils/calendar-day";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { headers } from "next/headers";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { makeOneSchool } from "../_test-utils/one-school";
import { endPlan } from "../_test-utils/plan-end";
import { type SchoolWorld, makeSchoolWorld } from "../_test-utils/school-world";
import { signInToSchool, signInWithSchoolSession, signOutOfSchool } from "../_test-utils/sign-in";
import { isStudentsSchoolGone } from "../access/reader";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { type SchoolAnswer } from "../access/school-answer";
import { YEAR_ENDED } from "../access/school-day";
import { workInSchool } from "../access/work-in-school";
import { moveStudent } from "../people/enrollments";
import { getMySchools } from "../schools/my-schools";
import { SCHOOL_SESSION_HEADER } from "../sessions/school-session-token";
import {
  makeClassCards,
  openClassCode,
  openStudentCard,
  openStudentPictures,
  seeClassKeys,
} from "./class-keys";
import { CODE_LETTERS, INVITATION_LENGTH, readTypedCode, showCode } from "./key-code";
import { KEY_PICTURES } from "./key-pictures";
import { listLockedOut } from "./locked-out";
import { findSignInClass, signInWithCard, signInWithNumber } from "./sign-in-student";

const WRONG_TRIES = 5;
/** What a class may get wrong in a day before its code stops, and before its teacher hears of it. */
const CLASS_TRIES = 60;
const MANY_TRIES = 20;
const AVA = 1;
const BEN = 2;
/** Riverside's grades 6 and 7 are 11 and 12 years old, so 6A taps pictures and 7B types. */
const NOAH = 1;

function ready<Data>(answer: SchoolAnswer<Data>): Data {
  if (answer.status !== "ready") {
    throw new Error(`Not ready: ${answer.status}`);
  }

  return answer.data;
}

/** Pictures that aren't this child's. */
function others(pictures: readonly string[]): string {
  return pictures.map((name) => KEY_PICTURES.find((other) => other !== name)).join(" ");
}

function tap(classCode: string, number: number, given: string) {
  return signInWithNumber({ classCode, given, isSharedDevice: true, number });
}

describe("how a student gets in", () => {
  let world: SchoolWorld;

  beforeAll(async () => {
    world = await makeSchoolWorld();
  });

  beforeEach(() => {
    signOutOfSchool();
  });

  const teach = <T>(act: () => Promise<T>) => world.as("principal", act);

  const openCode = async (classId: string, isNew = false) => {
    const answer = await teach(() => changeSchool(openClassCode, { classId, isNew }));
    return ready(answer).code;
  };

  const openPictures = async (enrollmentId: string, isNew = false) => {
    const answer = await teach(() => changeSchool(openStudentPictures, { enrollmentId, isNew }));
    return ready(answer).pictures;
  };

  const openCard = async (enrollmentId: string, isLost = false) => {
    const answer = await teach(() => changeSchool(openStudentCard, { enrollmentId, isLost }));
    return ready(answer).card;
  };

  async function getBen() {
    const students = await workInSchool(world.home.schoolId, ({ db: client }) =>
      client.query.enrollments.findMany({
        orderBy: { number: "asc" },
        where: { classId: world.home.classId },
      }),
    );

    return students?.[1]?.id ?? "";
  }

  it("with a class code that shows numbers, and never a name", async () => {
    const code = await openCode(world.home.classId);
    signOutOfSchool();
    const found = await findSignInClass(showCode(code).toLowerCase());

    expect(found).toMatchObject({
      code,
      name: "6A",
      numbers: [
        { number: AVA, way: "pictures" },
        { number: BEN, way: "pictures" },
      ],
      school: { name: "Riverside Middle School" },
    });

    expect(JSON.stringify(found)).not.toMatch(/Ava|Moss|Ben|Ito/u);
    expect(found).toMatchObject({ hasEmails: false });

    await expect(findSignInClass("BBBBBB")).resolves.toBeNull();
    await expect(findSignInClass("")).resolves.toBeNull();
  });

  it("with a class code that says somebody there uses an email, and not whose it is", async () => {
    const { classId, personId, schoolId } = world.home;
    const code = await openCode(classId);
    const address = `${randomUUID()}@student.test`;

    // On a second record, which somebody found out is theirs too.
    const second = { givenName: "Ava", mergedIntoId: personId, searchName: "ava" };

    await workInSchool(schoolId, async ({ db: client }) => {
      const { id } = foundRow(await client.insert(tables.schoolPeople).values(second).returning());

      await client.insert(tables.studentEmails).values({ address, personId: id });
    });

    signOutOfSchool();
    const found = await findSignInClass(code);

    expect(found).toMatchObject({ hasEmails: true });
    expect(JSON.stringify(found)).not.toContain(address);

    await workInSchool(schoolId, ({ db: client }) =>
      client.delete(tables.studentEmails).where(eq(tables.studentEmails.address, address)),
    );
  });

  it("with their number and pictures, the same each time they're opened", async () => {
    const code = await openCode(world.home.classId);
    const pictures = await openPictures(world.home.enrollmentId);

    await expect(openPictures(world.home.enrollmentId)).resolves.toStrictEqual(pictures);

    signOutOfSchool();

    await expect(tap(code, AVA, pictures.join(" "))).resolves.toMatchObject({ status: "ready" });
    await expect(tap(code, AVA, others(pictures))).resolves.toStrictEqual({ status: "wrong" });
    await expect(tap(code, 9, pictures.join(" "))).resolves.toStrictEqual({ status: "notFound" });
  });

  it("older, with their number and what's on their card", async () => {
    const { classId, enrollmentId } = world.homeElsewhere;
    const code = await openCode(classId);
    const card = await openCard(enrollmentId);
    signOutOfSchool();

    await expect(findSignInClass(code)).resolves.toMatchObject({
      numbers: [{ number: NOAH, way: "card" }],
    });

    await expect(tap(code, NOAH, showCode(card.code))).resolves.toMatchObject({ status: "ready" });
    await expect(tap(code, NOAH, "BBBBBB")).resolves.toStrictEqual({ status: "wrong" });

    // Right, on a device nobody said whose it is: asked before anything is saved.
    await expect(signInWithCard({ isSharedDevice: null, link: card.link })).resolves.toStrictEqual({
      classCode: code,
      session: { status: "askDevice" },
    });
  });

  it("with the square on a card, until it's lost, which also ends what it opened", async () => {
    const { enrollmentId, personId, schoolId } = world.home;
    const card = await openCard(enrollmentId);

    expect(card).toMatchObject({ name: "Ava", number: AVA });
    await expect(openCard(enrollmentId)).resolves.toStrictEqual(card);

    signOutOfSchool();

    await expect(signInWithCard({ isSharedDevice: true, link: card.link })).resolves.toMatchObject({
      session: { status: "ready" },
    });

    const countSessions = () =>
      db.$count(
        tables.schoolSessions,
        matching.schoolSessions({ key: { kind: "card" }, personId, schoolId }),
      );

    await expect(countSessions()).resolves.toBe(1);

    const next = await openCard(enrollmentId, true);

    expect(next.link).not.toBe(card.link);
    await expect(countSessions()).resolves.toBe(0);

    signOutOfSchool();

    const forged = `${card.link.slice(0, -1)}${card.link.endsWith("A") ? "B" : "A"}`;

    const lost = await Promise.all(
      [card.link, forged, "", "not a card"].map((link) =>
        signInWithCard({ isSharedDevice: true, link }),
      ),
    );

    expect(lost.map(({ session }) => session.status)).toStrictEqual(
      Array.from({ length: 4 }, () => "notFound"),
    );
  });

  it("stops after five wrong tries, all at once too, and their teacher hears of it", async () => {
    const enrollmentId = await getBen();
    const code = await openCode(world.home.classId);
    const pictures = await openPictures(enrollmentId);
    signOutOfSchool();

    const tries = await Promise.all(
      Array.from({ length: 12 }, () => tap(code, BEN, others(pictures))),
    );

    expect(tries.filter(({ status }) => status === "wrong")).toHaveLength(WRONG_TRIES - 1);
    await expect(tap(code, BEN, pictures.join(" "))).resolves.toStrictEqual({ status: "stopped" });

    const seen = await world.as("mathTeacher", () => askSchool(listLockedOut, {}));

    expect(ready(seen)).toMatchObject({
      guessedAt: [],
      students: [{ className: "6A", name: "Ben Ito" }],
    });

    const keys = await world.as("mathTeacher", () =>
      askSchool(seeClassKeys, { classId: world.home.classId }),
    );

    expect(ready(keys).students.map(({ isLockedOut }) => isLockedOut)).toStrictEqual([false, true]);

    // A wrong try never showed anybody the right ones, so the child has nothing new to learn.
    await expect(openPictures(enrollmentId)).resolves.toStrictEqual(pictures);

    signOutOfSchool();

    await expect(tap(code, BEN, pictures.join(" "))).resolves.toMatchObject({ status: "ready" });

    const after = await world.as("mathTeacher", () => askSchool(listLockedOut, {}));

    expect(ready(after)).toStrictEqual({ guessedAt: [], students: [] });
  });

  it("counts a day's wrong tries whoever gets in between them, and starts again the next day", async () => {
    const { enrollmentId, schoolId } = world.home;
    const code = await openCode(world.home.classId);
    const pictures = await openPictures(enrollmentId, true);
    signOutOfSchool();

    const wrong = () => tap(code, AVA, others(pictures));
    const right = () => tap(code, AVA, pictures.join(" "));

    await wrong();
    await wrong();

    await expect(right()).resolves.toMatchObject({ status: "ready" });

    // As if both were yesterday's.
    await workInSchool(schoolId, ({ db: client }) =>
      client
        .update(tables.schoolKeys)
        .set({ triedOn: new Date(Date.now() - 2 * MS_PER_DAY) })
        .where(
          matching.schoolKeys({ enrollmentId, kind: "pictures", stoppedAt: { isNull: true } }),
        ),
    );

    for (let turn = 1; turn < WRONG_TRIES; turn += 1) {
      // oxlint-disable-next-line no-await-in-loop -- One after the other, as somebody guesses.
      await expect(wrong()).resolves.toStrictEqual({ status: "wrong" });
      // oxlint-disable-next-line no-await-in-loop -- The child gets in between their guesses.
      await expect(right()).resolves.toMatchObject({ status: "ready" });
    }

    await expect(wrong()).resolves.toStrictEqual({ status: "stopped" });
    await expect(right()).resolves.toStrictEqual({ status: "stopped" });
  });

  it("tells the teacher a class is being guessed at, then stops its code", async () => {
    const { classId, enrollmentId, schoolId } = world.home;
    const code = await openCode(classId, true);
    const pictures = await openPictures(enrollmentId, true);
    signOutOfSchool();

    const guessAfter = async (tries: number) => {
      await workInSchool(schoolId, ({ db: client }) =>
        client
          .update(tables.schoolKeys)
          .set({ wrongTries: tries - 1 })
          .where(matching.schoolKeys({ classId, kind: "classCode", stoppedAt: { isNull: true } })),
      );

      await tap(code, AVA, others(pictures));
    };

    const seeGuessed = async () => {
      const seen = await world.as("mathTeacher", () => askSchool(listLockedOut, {}));
      signOutOfSchool();
      return ready(seen).guessedAt;
    };

    // The first of today, which is what dates the count.
    await tap(code, AVA, others(pictures));

    await expect(seeGuessed()).resolves.toStrictEqual([]);

    await guessAfter(MANY_TRIES);

    await expect(seeGuessed()).resolves.toMatchObject([{ classId, className: "6A" }]);
    await expect(findSignInClass(code)).resolves.not.toBeNull();

    await guessAfter(CLASS_TRIES);

    await expect(findSignInClass(code)).resolves.toBeNull();
    await expect(seeGuessed()).resolves.toMatchObject([{ classId, className: "6A" }]);

    await expect(openCode(classId)).resolves.not.toBe(code);
    await expect(seeGuessed()).resolves.toStrictEqual([]);
  });

  it("again with a new code, however many others were tried out, and never with what was taken back", async () => {
    const { classId, enrollmentId, schoolId } = world.home;
    const code = await openCode(classId);
    const pictures = await openPictures(enrollmentId);
    signOutOfSchool();

    const guess = (classCode: string) =>
      Promise.all(Array.from({ length: WRONG_TRIES }, () => tap(classCode, AVA, others(pictures))));

    await guess(code);

    await expect(tap(code, AVA, pictures.join(" "))).resolves.toStrictEqual({ status: "stopped" });

    const next = await openCode(classId, true);
    signOutOfSchool();

    await expect(tap(next, AVA, pictures.join(" "))).resolves.toMatchObject({ status: "ready" });

    await guess(next);
    await openPictures(enrollmentId, true);
    await openCode(classId, true);

    const keys = await workInSchool(schoolId, ({ db: client }) =>
      client.query.schoolKeys.findMany({
        columns: { stoppedAt: true, wrongTries: true },
        limit: 2,
        orderBy: { createdAt: "desc" },
        where: { enrollmentId, kind: "pictures" },
      }),
    );

    expect(keys).toStrictEqual([
      { stoppedAt: null, wrongTries: 0 },
      { stoppedAt: expect.any(Date), wrongTries: 0 },
    ]);
  });

  it("with pictures only until the day ends, whatever the device says it is", async () => {
    const code = await openCode(world.home.classId);
    const pictures = await openPictures(world.home.enrollmentId);
    signOutOfSchool();

    const session = await signInWithNumber({
      classCode: code,
      given: pictures.join(" "),
      isSharedDevice: false,
      number: AVA,
    });

    const lasts = "endsAt" in session ? session.endsAt.getTime() - Date.now() : null;

    // The day the clocks go back has 25 hours.
    expect(lasts).toBeLessThan(2 * MS_PER_DAY);
  });

  it("with nothing of the class they left, nor what it had opened", async () => {
    const LIA = ["Lia", "Fontes"] as const;

    const school = await makeOneSchool({
      classes: [
        { grade: "6", name: "6A", students: [LIA], subjects: ["math"] },
        { grade: "6", name: "6B", students: [["Theo", "Reis"]], subjects: ["math"] },
      ],
      staff: [{ name: ["Nadia", "Yoon"], role: "counselor" }],
    });

    const { schoolId, signIn } = school;

    const printCard = async (enrollmentId: string) =>
      ready(await changeSchool(openStudentCard, { enrollmentId, isLost: false })).card.link;

    const old = await printCard(school.enrollmentId(LIA));
    signOutOfSchool();
    const { session } = await signInWithCard({ isSharedDevice: true, link: old });

    const asLia = () =>
      vi
        .mocked(headers)
        .mockResolvedValue(
          new Headers({ [SCHOOL_SESSION_HEADER]: session.status === "ready" ? session.token : "" }),
        );

    asLia();

    await expect(getMySchools()).resolves.toMatchObject({ current: { id: schoolId } });

    await signIn();

    const { enrollmentId } = ready(
      await changeSchool(moveStudent, {
        classId: school.classId("6B"),
        from: getIsoDay({ now: new Date(), timeZone: "America/Chicago" }),
        personId: school.personId(LIA),
      }),
    );

    const next = await printCard(enrollmentId);
    signOutOfSchool();

    const [left, now] = [
      await signInWithCard({ isSharedDevice: true, link: old }),
      await signInWithCard({ isSharedDevice: true, link: next }),
    ];

    expect([left.session.status, now.session.status]).toStrictEqual(["notFound", "ready"]);

    asLia();

    await expect(getMySchools()).resolves.toBeNull();
  });

  it("not at all in a practice space, nor before two people are named to answer", async () => {
    const { home, practice } = world;
    await signInToSchool(world.accounts.practicePrincipal);

    await expect(
      changeSchool(makeClassCards, { classId: practice.classId }),
    ).resolves.toStrictEqual({ reason: "practiceSpace", status: "refused" });

    const code = await openCode(home.classId);
    const where = { id: home.schoolId } satisfies Filter<"schools">;
    const { settings } = foundRow(await db.query.schools.findFirst({ where }));
    await db.update(tables.schools).set({ settings: {} }).where(matching.schools(where));
    signOutOfSchool();

    await expect(findSignInClass(code)).resolves.toBeNull();

    await expect(
      teach(() => changeSchool(openClassCode, { classId: home.classId, isNew: false })),
    ).resolves.toStrictEqual({ reason: "needsHelpers", status: "refused" });

    await db
      .update(tables.schools)
      .set({ settings: settings ?? {} })
      .where(matching.schools(where));
  });

  it("leaving who, from where and when for the law, and nothing else", async () => {
    const code = await openCode(world.home.classId);
    const pictures = await openPictures(world.home.enrollmentId, true);
    signOutOfSchool();
    vi.mocked(headers).mockResolvedValue(new Headers({ "x-forwarded-for": "203.0.113.7" }));
    await tap(code, AVA, pictures.join(" "));

    const { personId } = world.home;

    const [session] = await db.query.schoolSessions.findMany({
      orderBy: { createdAt: "desc" },
      where: { personId },
    });

    const record = await db.query.accessRecords.findFirst({ where: { id: session?.id ?? "" } });

    expect(record).toStrictEqual({
      createdAt: expect.any(Date),
      id: session?.id,
      ipAddress: "203.0.113.7",
      userId: personId,
    });
  });

  it("sixty at once from one address, and nobody waits or is refused", async () => {
    const code = await openCode(world.home.classId);
    const pictures = await openPictures(world.home.enrollmentId);
    signOutOfSchool();

    const all = await Promise.all(
      Array.from({ length: 60 }, () => tap(code, AVA, pictures.join(" "))),
    );

    expect(new Set(all.map(({ status }) => status))).toStrictEqual(new Set(["ready"]));
  });
});

describe("what opened a class whose year is over", () => {
  const LIA = ["Lia", "Fontes"] as const;
  const today = new Date();
  const daysAgo = new Date(Date.now() - 2 * MS_PER_DAY);

  /** A school whose year ended that day, with what let Lia in all year. */
  async function endYear(lastDay: Date) {
    const school = await makeOneSchool({
      classes: [{ grade: "6", name: "6A", students: [LIA], subjects: ["math"] }],
      staff: [{ name: ["Nadia", "Yoon"], role: "counselor" }],
    });

    const classId = school.classId("6A");
    const enrollmentId = school.enrollmentId(LIA);
    const { code } = ready(await changeSchool(openClassCode, { classId, isNew: false }));
    const { card } = ready(await changeSchool(openStudentCard, { enrollmentId, isLost: false }));

    const { pictures } = ready(
      await changeSchool(openStudentPictures, { enrollmentId, isNew: false }),
    );

    await school.within(async (client) => {
      await client.update(tables.enrollments).set({ endsOn: lastDay, whyEnded: YEAR_ENDED });

      await client
        .update(tables.schoolYears)
        .set({ endsOn: lastDay })
        .where(eq(tables.schoolYears.id, school.yearId));
    });

    const enter = async () => {
      const [card1, number] = [
        await signInWithCard({ isSharedDevice: true, link: card.link }),
        await tap(code, AVA, pictures.join(" ")),
      ];

      return [card1.session.status, number.status];
    };

    return { ...school, classId, enter, findCode: () => findSignInClass(code) };
  }

  it("still opens it until it's closed, and then nothing does, whoever holds it", async () => {
    const { classId, enter, findCode, personId, schoolId, within, yearId } = await endYear(daysAgo);
    const keys = ready(await askSchool(seeClassKeys, { classId }));

    expect(keys).toMatchObject({ missing: null, students: [{ name: "Lia Fontes" }] });

    const token = await signInWithSchoolSession({ personId: personId(LIA), schoolId });
    signOutOfSchool();

    await expect(enter()).resolves.toStrictEqual(["ready", "ready"]);

    await within((client) =>
      client
        .update(tables.schoolYears)
        .set({ state: "closed" })
        .where(eq(tables.schoolYears.id, yearId))
        .returning()
        .then(foundRow),
    );

    await expect(enter()).resolves.toStrictEqual(["notFound", "notFound"]);
    await expect(findCode()).resolves.toBeNull();

    vi.mocked(headers).mockResolvedValue(new Headers({ [SCHOOL_SESSION_HEADER]: token }));

    await expect(getMySchools()).resolves.toBeNull();
  });

  it("stops the day it's closed, for a child who has another card in their new class", async () => {
    const { enter, personId, schoolId, within, yearId } = await endYear(today);
    const token = await signInWithSchoolSession({ personId: personId(LIA), schoolId });

    await within(async (client) => {
      const { rules } = foundRow(
        await client.query.schoolYears.findFirst({ where: { id: yearId } }),
      );

      const next = foundRow(
        await client
          .insert(tables.schoolYears)
          .values({
            endsOn: new Date(Date.now() + MS_PER_DAY),
            name: "Next",
            rules: rules ?? {},
            schoolId,
            startsOn: daysAgo,
            state: "open",
          })
          .returning(),
      );

      const into = foundRow(
        await client
          .insert(tables.schoolClasses)
          .values({ gradeKeys: ["7"], name: "7A", yearId: next.id })
          .returning(),
      );

      await client
        .insert(tables.enrollments)
        .values({
          classId: into.id,
          gradeKey: "7",
          kind: "main",
          personId: personId(LIA),
          startsOn: daysAgo,
        });

      await client
        .update(tables.schoolYears)
        .set({ state: "closed" })
        .where(eq(tables.schoolYears.id, yearId));
    });

    signOutOfSchool();

    await expect(enter()).resolves.toStrictEqual(["notFound", "notFound"]);

    // Nor does whoever was already in with it stay.
    vi.mocked(headers).mockResolvedValue(new Headers({ [SCHOOL_SESSION_HEADER]: token }));

    await expect(getMySchools()).resolves.toBeNull();
  });
});

describe("what a school opened before it left", () => {
  it("opens nothing, says so, and ends who was in", async () => {
    const ava = ["Ava", "Moss"] as const;

    const school = await makeOneSchool({
      classes: [{ grade: "6", name: "6A", students: [ava], subjects: ["math"] }],
      staff: [{ name: ["Nadia", "Yoon"], role: "counselor" }],
    });

    const { schoolId } = school;
    const enrollmentId = school.enrollmentId(ava);

    const { code } = ready(
      await changeSchool(openClassCode, { classId: school.classId("6A"), isNew: false }),
    );

    const { card } = ready(await changeSchool(openStudentCard, { enrollmentId, isLost: false }));

    const { pictures } = ready(
      await changeSchool(openStudentPictures, { enrollmentId, isNew: false }),
    );

    const token = await signInWithSchoolSession({ personId: school.personId(ava), schoolId });

    async function enter(daysSincePlan: number) {
      await endPlan([schoolId], daysSincePlan);

      signOutOfSchool();
      const found = await findSignInClass(code);
      const number = await tap(code, AVA, pictures.join(" "));
      const { session } = await signInWithCard({ isSharedDevice: true, link: card.link });

      vi.mocked(headers).mockResolvedValue(new Headers({ [SCHOOL_SESSION_HEADER]: token }));
      const [mine, isGone] = [await getMySchools(), await isStudentsSchoolGone()];

      return {
        card: session.status,
        code: typeof found === "string" ? found : found?.name,
        isGone,
        isIn: mine !== null,
        number: number.status,
      };
    }

    // Its records can still be read, so its students still get in.
    await expect(enter(119)).resolves.toStrictEqual({
      card: "ready",
      code: "6A",
      isGone: false,
      isIn: true,
      number: "ready",
    });

    await expect(enter(121)).resolves.toStrictEqual({
      card: "schoolLeft",
      code: "schoolLeft",
      isGone: true,
      isIn: false,
      number: "schoolLeft",
    });
  });
});

describe("a code as people type it", () => {
  it("reads any case, dashes, spaces and the letters that aren't in one", () => {
    expect(readTypedCode(" k7m-2qp ")).toBe("K7M2QP");
    expect(readTypedCode("SZ8")).toBe("52B");
    expect(readTypedCode("K7M2QPK7M2QP")).toBe("K7M2QP");
    expect(readTypedCode("k7m2-qpk7m2", INVITATION_LENGTH)).toBe("K7M2QPK7");
    expect(showCode("K7M2QPK7")).toBe("K7M2-QPK7");
    expect(CODE_LETTERS).not.toMatch(/[01AEILOU8SZ]/u);
  });
});
