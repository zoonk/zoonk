import { randomUUID } from "node:crypto";
import { db, eq, matching, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { runDeferredWork } from "../../_test-utils/deferred-work";
import { signInStaffWithPasskey } from "../../_test-utils/staff-approval";
import { makeOneSchool } from "../_test-utils/one-school";
import { resetMail } from "../_test-utils/reset-mail";
import { setSettings } from "../_test-utils/set-settings";
import { signInToSchool, signOutOfSchool } from "../_test-utils/sign-in";
import {
  EIGHTH,
  SEVENTH,
  type TeacherAlone,
  admitTeacherAlone,
  makeTeacherAlone,
} from "../_test-utils/teacher-alone";
import { ready } from "../_test-utils/test-school";
import { isStudentsSchoolGone } from "../access/reader";
import { askSchool, changeSchool, openSchoolRecord } from "../access/run-school-capability";
import { readSchoolFacts } from "../access/school-facts";
import { unseal } from "../access/seal";
import { changeClass } from "../classes/change-class";
import { listClasses } from "../classes/list-classes";
import { bring } from "../imports/_test-utils/bring";
import { saveImport } from "../imports/import-capabilities";
import { makeClassCards, openClassCode, seeClassKeys } from "../keys/class-keys";
import { findSignInClass, signInWithCard } from "../keys/sign-in-student";
import { askAtStudentDoor, passStudentDoor } from "../keys/student-door";
import { saveStudentEmails } from "../people/student-emails";
import { askForPerson } from "../safety/asks";
import { readHelperAddress } from "../safety/helper-address";
import { changeHelpers } from "../safety/helper-settings";
import { seeAsks } from "../safety/see-asks";
import { getMySchools } from "../schools/my-schools";
import {
  type Staff,
  askColleague,
  codeTo,
  countSessions,
  enterWithCard,
  mailsTo,
  readAdmission,
  settle,
  stop,
} from "./_test-utils/ask-flow";
import { sayYesAsColleague, stopAnswering } from "./colleague";
import { seeAdmission } from "./see-admission";

vi.mock("@zoonk/auth", () => import("../../../../auth/src/testing"));

const CLOSED = { card: "schoolLeft", code: "schoolLeft" };

/** What a student hears at the door, with the class's code and with their card. */
async function knock({ classCode, link }: { classCode: string; link: string }) {
  signOutOfSchool();
  const found = await findSignInClass(classCode);
  const { session } = await signInWithCard({ isSharedDevice: true, link });
  return { card: session.status, code: typeof found === "string" ? found : "open" };
}

describe("a space our team approved", { timeout: 60_000 }, () => {
  let alone: TeacherAlone;
  let staff: Staff;
  let admitted: Awaited<ReturnType<typeof admitTeacherAlone>>;

  beforeEach(async () => {
    resetMail();
    staff = await signInStaffWithPasskey();
    alone = await makeTeacherAlone();
    admitted = await admitTeacherAlone(alone);
    await alone.signIn();
  }, 60_000);

  it("is still refused a birth date, a family, a photo, a health note and an address by the database", async () => {
    const { personId, within } = alone;
    const iris = personId("Iris");
    const teresa = alone.teacherId;

    const tries = {
      address: within((client) =>
        client
          .insert(tables.contacts)
          .values({ address: "mother@home.example", channel: "email", personId: iris }),
      ),
      birthDate: within((client) =>
        client
          .update(tables.schoolPeople)
          .set({ birthDate: new Date("2012-03-04") })
          .where(eq(tables.schoolPeople.id, iris)),
      ),
      consent: within((client) =>
        client
          .insert(tables.schoolConsents)
          .values({
            answer: true,
            answeredAt: new Date(),
            answeredBy: "Someone",
            personId: iris,
            proof: {},
            purpose: "ai",
          }),
      ),
      family: within((client) =>
        client
          .insert(tables.guardians)
          .values({ adultId: teresa, childId: iris, relation: "mother" }),
      ),
      familySession: within((client) =>
        client
          .insert(tables.schoolSessions)
          .values({
            endsAt: new Date("2099-01-01"),
            kind: "family",
            personId: iris,
            tokenDigest: randomUUID(),
          }),
      ),
      health: within((client) =>
        client
          .insert(tables.personNotes)
          .values({
            area: "health",
            happenedOn: new Date("2026-09-16"),
            kind: "medicine",
            personId: iris,
            words: "sealed",
          }),
      ),
      homeAddress: within((client) =>
        client
          .update(tables.schoolPeople)
          .set({ homeAddress: "sealed" })
          .where(eq(tables.schoolPeople.id, iris)),
      ),
      number: within((client) =>
        client
          .update(tables.schoolPeople)
          .set({ officialNumbers: "sealed" })
          .where(eq(tables.schoolPeople.id, iris)),
      ),
      photo: within((client) =>
        client
          .update(tables.schoolPeople)
          .set({ photoUrl: "https://example.com/iris.webp" })
          .where(eq(tables.schoolPeople.id, iris)),
      ),
    };

    const refused = await Promise.all(
      Object.entries(tries).map(async ([name, tried]) => {
        const said = await tried.then(
          () => "saved",
          (error: unknown) => (error instanceof Error ? String(error.cause) : ""),
        );

        return [name, said.includes('policy "school_records') ? "refused" : said];
      }),
    );

    expect(Object.fromEntries(refused)).toStrictEqual(
      Object.fromEntries(Object.keys(tries).map((name) => [name, "refused"])),
    );
  });

  it("opens for the class that's old enough, and closes by itself when its grade changes", async () => {
    const { classId, enrollmentId, personId } = alone;

    await expect(changeSchool(makeClassCards, { classId: classId("7B") })).resolves.toMatchObject({
      reason: "tooYoung",
    });

    await expect(
      changeSchool(openClassCode, { classId: classId("7B"), isNew: false }),
    ).resolves.toMatchObject({ reason: "tooYoung" });

    await expect(
      changeSchool(saveStudentEmails, { emails: "noa@gmail.com", personId: personId("Noa") }),
    ).resolves.toMatchObject({ reason: "tooYoung" });

    await expect(askSchool(seeClassKeys, { classId: classId("7B") })).resolves.toMatchObject({
      data: { missing: "age" },
    });

    const saveIris = (emails: string) =>
      changeSchool(saveStudentEmails, { emails, personId: personId("Iris") });

    await ready(saveIris("iris@gmail.com"));

    const { classCode, comeBack, link } = await enterWithCard(alone);
    await alone.signIn();

    // An 8th grade that turns out to be a class of both.
    await ready(changeSchool(changeClass, { classId: classId("8A"), gradeKeys: ["7", "8"] }));

    // The email they logged in with can go, and no other takes its place.
    await expect(saveIris("iris@uni.example")).resolves.toMatchObject({ reason: "tooYoung" });

    await ready(saveIris(""));

    comeBack();

    await expect(getMySchools()).resolves.toBeNull();
    await expect(isStudentsSchoolGone()).resolves.toBe(true);

    await expect(knock({ classCode, link })).resolves.toStrictEqual(CLOSED);

    // One student moved to the younger grade inside a class that's still the older one's.
    await alone.within((client) =>
      client
        .update(tables.schoolClasses)
        .set({ gradeKeys: ["8"] })
        .where(eq(tables.schoolClasses.id, classId("8A"))),
    );

    comeBack();

    await expect(getMySchools()).resolves.not.toBeNull();

    await alone.within((client) =>
      client
        .update(tables.enrollments)
        .set({ gradeKey: "7" })
        .where(eq(tables.enrollments.id, enrollmentId("Iris"))),
    );

    await expect(getMySchools()).resolves.toBeNull();
  });

  it("lets a Brazilian 8º ano in, and a 7º never", async () => {
    const brazil = await makeTeacherAlone({ place: "BR" });
    await admitTeacherAlone(brazil);

    await expect(askSchool(seeClassKeys, { classId: brazil.classId("7B") })).resolves.toMatchObject(
      { data: { missing: "age" } },
    );

    await expect(
      changeSchool(makeClassCards, { classId: brazil.classId("7B") }),
    ).resolves.not.toMatchObject({ status: "ready" });

    const { comeBack } = await enterWithCard(brazil);
    comeBack();

    await expect(getMySchools()).resolves.toMatchObject({ kind: "student" });
  });

  it("lets a 15-year-old in with an email of their own, and never with a colleague's", async () => {
    const teens = { ...EIGHTH, grade: "EM1", name: "1A" };
    const brazil = await makeTeacherAlone({ classes: [teens], place: "BR" });
    await admitTeacherAlone(brazil);
    const { address, personId } = brazil;
    const email = `iris.${randomUUID()}@gmail.com`;
    const flush = runDeferredWork();

    const save = (emails: string) =>
      changeSchool(saveStudentEmails, { emails, personId: personId("Iris") });

    await expect(save(address("rita"))).resolves.toMatchObject({ reason: "familyEmail" });

    await ready(save(email));
    signOutOfSchool();

    const attemptId = randomUUID();
    await askAtStudentDoor({ address: email, attemptId });
    await flush();

    const entered = await passStudentDoor({
      address: email,
      attemptId,
      code: codeTo(email),
      isSharedDevice: false,
      schoolId: null,
    });

    expect(entered.status).toBe("ready");
  });

  it("closes every student's session at once when we stop it, in the middle of whatever they do", async () => {
    const { schoolId } = alone;
    const { classCode, comeBack, link } = await enterWithCard(alone);
    comeBack();

    await expect(getMySchools()).resolves.not.toBeNull();

    await expect(stop(staff, admitted.admissionId)).resolves.toStrictEqual({ status: "stopped" });
    await expect(stop(staff, admitted.admissionId)).resolves.toStrictEqual({ status: "notFound" });

    await expect(countSessions(schoolId)).resolves.toBe(0);

    comeBack();

    await expect(getMySchools()).resolves.toBeNull();

    await expect(knock({ classCode, link })).resolves.toStrictEqual(CLOSED);

    // A key and a session are the database's to refuse again.
    await alone.signIn();

    await expect(
      changeSchool(makeClassCards, { classId: alone.classId("8A") }),
    ).resolves.toMatchObject({ reason: "practiceSpace" });
  });

  it("erases a list nobody finished when we stop it, with the emails it held", async () => {
    const { schoolId, within } = alone;

    const importId = await bring(schoolId, "Name,Class,Student email\nLena Ito,8A,lena@gmail.com");

    const readList = () =>
      within((client) => client.query.schoolImports.findFirst({ where: { id: importId } }));

    const before = await readList();

    expect(unseal(before?.content ?? "")).toContain("lena@gmail.com");

    await stop(staff, admitted.admissionId);

    await expect(readList()).resolves.toBeUndefined();

    await alone.signIn();

    await expect(changeSchool(saveImport, { importId, schoolId })).resolves.toMatchObject({
      reason: "notFound",
    });

    await expect(
      within((client) => client.query.studentEmails.findFirst()),
    ).resolves.toBeUndefined();
  });

  it("closes this teacher's request when their colleague leaves, and nobody else's", async () => {
    const other = await makeTeacherAlone();
    const theirs = await admitTeacherAlone(other);
    await enterWithCard(alone);

    for (const [colleague, schoolId] of [
      [admitted.colleague, alone.schoolId],
      [theirs.colleague, other.schoolId],
    ] as const) {
      // oxlint-disable-next-line no-await-in-loop -- One after the other, with the other's still open.
      await signInToSchool(colleague);

      // oxlint-disable-next-line no-await-in-loop -- See above.
      await expect(changeSchool(stopAnswering, { schoolId })).resolves.toMatchObject({
        data: { isClosed: true },
      });

      // oxlint-disable-next-line no-await-in-loop -- See above.
      await expect(readAdmission(schoolId)).resolves.toMatchObject({ stoppedAt: expect.any(Date) });

      // oxlint-disable-next-line no-await-in-loop -- See above.
      await expect(readSchoolFacts(schoolId)).resolves.toMatchObject({ admitsStudents: false });
    }

    await expect(countSessions(alone.schoolId)).resolves.toBe(0);
  });

  it("lets the colleague leave after we stopped it too, and says nothing new to the teacher", async () => {
    const { account, schoolId } = alone;
    await stop(staff, admitted.admissionId);
    const told = mailsTo(account.email).length;
    const flush = runDeferredWork();

    await signInToSchool(admitted.colleague);
    await ready(changeSchool(stopAnswering, { schoolId }));
    await flush();

    await expect(getMySchools()).resolves.toMatchObject({ schools: [] });
    expect(mailsTo(account.email)).toHaveLength(told);
  });

  it("can be asked for again with the same colleague, after we stopped it", async () => {
    const { address, schoolId } = alone;
    await stop(staff, admitted.admissionId);
    await alone.signIn();

    const link = await askColleague(alone);
    signOutOfSchool();
    await sayYesAsColleague({ code: null, link });

    await expect(sayYesAsColleague({ code: codeTo(address("rita")), link })).resolves.toStrictEqual(
      { status: "yes" },
    );

    const { colleagueId, id } = await readAdmission(schoolId);

    expect(colleagueId).toBe(admitted.colleagueId);

    await expect(settle(staff, id)).resolves.toStrictEqual({ status: "approved" });
  });

  it("closes when the colleague leaves, or their account is gone, and opens to nobody the teacher picks", async () => {
    const { schoolId, teacherId } = alone;
    const { comeBack } = await enterWithCard(alone);

    // The account is deleted with nothing said here.
    await db
      .delete(tables.schoolLogins)
      .where(matching.schoolLogins({ personId: admitted.colleagueId }));

    comeBack();

    await expect(getMySchools()).resolves.toBeNull();
    await expect(isStudentsSchoolGone()).resolves.toBe(true);

    await db
      .insert(tables.schoolLogins)
      .values({ personId: admitted.colleagueId, schoolId, userId: admitted.colleague.id });

    await expect(getMySchools()).resolves.not.toBeNull();

    // The teacher can't name the two by themselves.
    await alone.signIn();

    const named = await changeSchool(changeHelpers, {
      helpers: [
        { personId: teacherId, place: "" },
        { personId: admitted.colleagueId, place: "" },
      ],
      minutes: 10,
      schoolId,
    });

    expect(named.status).not.toBe("ready");

    // Nor stop for the colleague, who does it themselves.
    await expect(changeSchool(stopAnswering, { schoolId })).resolves.toMatchObject({
      reason: "notYours",
    });

    await signInToSchool(admitted.colleague);
    await ready(changeSchool(stopAnswering, { schoolId }));

    comeBack();

    await expect(getMySchools()).resolves.toBeNull();

    await signInToSchool(admitted.colleague);

    await expect(getMySchools()).resolves.toMatchObject({ schools: [] });

    await alone.signIn();

    await expect(askSchool(seeAdmission, { schoolId })).resolves.toMatchObject({
      data: { lastEnded: "stopped", state: "filling" },
    });
  });

  it("is no way out for whoever a school named to answer, where two always stay", async () => {
    const school = await makeOneSchool({
      staff: [{ name: ["Nadia", "Reyes"], role: "counselor" }],
    });

    const helpers = [school.personId(["Paula", "Nadar"]), school.personId(["Nadia", "Reyes"])];
    await setSettings(school.schoolId, { helpers });

    await expect(changeSchool(stopAnswering, { schoolId: school.schoolId })).resolves.toMatchObject(
      { reason: "notYours" },
    );

    const facts = await readSchoolFacts(school.schoolId);

    expect(facts?.settings.helpers).toStrictEqual(helpers);
  });

  it("shows the colleague who asked for an adult, at the same moment as the teacher, and nothing else", async () => {
    const { personId, schoolId } = alone;
    const { comeBack } = await enterWithCard(alone);
    comeBack();
    await ready(changeSchool(askForPerson, { personId: personId("Iris") }));

    const asked = { data: { asks: [{ className: "8A", name: "Iris" }] }, status: "ready" };

    for (const account of [admitted.colleague, alone.account]) {
      // oxlint-disable-next-line no-await-in-loop -- One after the other.
      await signInToSchool(account);

      // oxlint-disable-next-line no-await-in-loop -- See above.
      await expect(openSchoolRecord(seeAsks, { schoolId })).resolves.toMatchObject(asked);
    }

    await signInToSchool(admitted.colleague);

    // "My classes" is the teacher's word for it, and the colleague may answer for two.
    await expect(getMySchools()).resolves.toMatchObject({
      current: { name: "Teresa Orr" },
      schools: [{ name: "Teresa Orr" }],
    });

    await expect(
      readHelperAddress({ personId: admitted.colleagueId, schoolId }),
    ).resolves.toMatchObject({ teacher: { isThem: false, name: "Teresa Orr" } });

    await expect(askSchool(seeAdmission, { schoolId })).resolves.toStrictEqual({
      status: "notFound",
    });

    await expect(askSchool(seeClassKeys, { classId: alone.classId("8A") })).resolves.toStrictEqual({
      status: "notFound",
    });

    const classes = await askSchool(listClasses, { schoolId });

    expect(JSON.stringify(classes)).not.toContain("8A");
  });

  it("keeps its students out of another space, and another space's out of it", async () => {
    const other = await makeTeacherAlone({ classes: [EIGHTH, SEVENTH] });
    await admitTeacherAlone(other);
    const { comeBack } = await enterWithCard(alone);
    comeBack();

    await expect(
      changeSchool(askForPerson, { personId: other.personId("Iris") }),
    ).resolves.toStrictEqual({ status: "notFound" });

    await alone.signIn();

    await expect(
      changeSchool(saveStudentEmails, {
        emails: "iris@gmail.com",
        personId: other.personId("Iris"),
      }),
    ).resolves.toStrictEqual({ status: "notFound" });

    await expect(
      changeSchool(makeClassCards, { classId: other.classId("8A") }),
    ).resolves.toStrictEqual({ status: "notFound" });
  });
});

describe("a space nobody approved", { timeout: 60_000 }, () => {
  it("is refused a student's key, session and email by the database", async () => {
    const { classId, enrollmentId, personId, schoolId, within } = await makeTeacherAlone();
    const iris = personId("Iris");

    const tries = [
      () =>
        within((client) =>
          client
            .insert(tables.schoolKeys)
            .values({ classId: classId("8A"), digest: randomUUID(), kind: "classCode" }),
        ),
      () =>
        within((client) =>
          client
            .insert(tables.schoolKeys)
            .values({ digest: randomUUID(), enrollmentId: enrollmentId("Iris"), kind: "card" }),
        ),
      () =>
        within((client) =>
          client.insert(tables.studentEmails).values({ address: "iris@gmail.com", personId: iris }),
        ),
      () =>
        within((client) =>
          client
            .insert(tables.schoolSessions)
            .values({
              endsAt: new Date("2099-01-01"),
              kind: "student",
              personId: iris,
              tokenDigest: randomUUID(),
            }),
        ),
    ];

    for (const tried of tries) {
      // oxlint-disable-next-line no-await-in-loop -- One after the other.
      await expect(tried()).rejects.toMatchObject({
        cause: { message: expect.stringContaining('policy "school_records') },
      });
    }

    // Nor can its own change say that it was.
    for (const change of [{ admitsStudentsAt: new Date() }, { confirmedAt: new Date() }]) {
      // oxlint-disable-next-line no-await-in-loop -- One after the other.
      await expect(
        within((client) =>
          client.update(tables.schools).set(change).where(eq(tables.schools.id, schoolId)),
        ),
      ).rejects.toThrow();
    }
  });

  it("can't be a school's way around its own agreement", async () => {
    const account = await userFixture({ name: "Paula" });

    expect(account.id).toBeTruthy();

    const { schoolId } = await makeTeacherAlone();

    await expect(
      db
        .update(tables.schools)
        .set({ admitsStudentsAt: new Date(), kind: "school" })
        .where(eq(tables.schools.id, schoolId)),
    ).rejects.toThrow();
  });
});
