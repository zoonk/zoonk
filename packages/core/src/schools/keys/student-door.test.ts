import { randomUUID } from "node:crypto";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { headers } from "next/headers";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { runDeferredWork } from "../../_test-utils/deferred-work";
import { leaveClass } from "../_test-utils/leave-class";
import { endPlan } from "../_test-utils/plan-end";
import { type SchoolWorld, type WorldPlace, makeSchoolWorld } from "../_test-utils/school-world";
import { asAccount, signInToSchool, signOutOfSchool } from "../_test-utils/sign-in";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { workInSchool } from "../access/work-in-school";
import { askFamilyCode, passFamilyCode } from "../families/family-code";
import { askAtFamilyDoor, passFamilyDoor } from "../families/family-door";
import { type FakeChannel, makeFakeChannel } from "../messages/_test-utils/fake-channel";
import { addGuardian } from "../people/family";
import { joinPeople, splitPeople } from "../people/join-people";
import { dropSharedEmails, saveStudentEmails } from "../people/student-emails";
import { getMySchools } from "../schools/my-schools";
import { SCHOOL_SESSION_HEADER } from "../sessions/school-session-token";
import { seeClassKeys } from "./class-keys";
import { askAtStudentDoor, passStudentDoor } from "./student-door";

const channels = vi.hoisted(() => ({ open: new Map() }));

vi.mock("../messages/channels/open-channels", () => ({ openChannels: () => channels.open }));

const TRIES = 5;
const CODES_A_DAY = 10;
const OWN_DEVICE_DAYS = 30;

type Pass = {
  address: string;
  attemptId: string;
  code: string;
  isSharedDevice?: boolean | null;
  schoolId?: string | null;
};

/** Tries a code, and keeps what it opens as this device would. */
async function pass(sent: Pass) {
  const answer = await passStudentDoor({ isSharedDevice: false, schoolId: null, ...sent });

  if (answer.status === "ready") {
    vi.mocked(headers).mockResolvedValue(new Headers({ [SCHOOL_SESSION_HEADER]: answer.token }));
  }

  return answer;
}

/** Who this device is, at every school it opens. */
async function whoIsIn() {
  const mine = await getMySchools();
  return mine ? { kind: mine.kind, schoolIds: mine.schools.map(({ id }) => id) } : null;
}

const write = ({ personId, schoolId }: WorldPlace, address: string) =>
  workInSchool(schoolId, ({ db: client }) =>
    client.insert(tables.studentEmails).values({ address, personId }),
  );

const wrongFor = (code: string) => (code === "111111" ? "222222" : "111111");

describe("a student who types their own email", { timeout: 60_000 }, () => {
  let world: SchoolWorld;
  let mail: FakeChannel;
  let email: string;
  let flush: () => Promise<void>;

  const codeAt = (address: string) =>
    /\d{6}/u.exec(mail.to(address).at(-1)?.title ?? "")?.[0] ?? "";

  const ask = async (address: string, attemptId: string) => {
    const { status } = await askAtStudentDoor({ address, attemptId });
    await flush();
    return status;
  };

  /** A code on its way to an address, as whoever reads that inbox sends it. */
  const getCode = async (address: string) => {
    const attemptId = randomUUID();
    await ask(address, attemptId);
    return { address, attemptId, code: codeAt(address) };
  };

  /** As the office does it on the student's page. */
  const saveAs = (personId: string, emails: string) =>
    asAccount(world.accounts.office, () => changeSchool(saveStudentEmails, { emails, personId }));

  beforeEach(async () => {
    world = await makeSchoolWorld();
    email = `ava-${randomUUID()}@uni.example`;
    mail = makeFakeChannel("email");
    channels.open = new Map([["email", mail.channel]]);
    flush = runDeferredWork();
    signOutOfSchool();
    await write(world.home, email);
  }, 60_000);

  it("gets one code, says whose device it is, and is in as themselves", async () => {
    const attemptId = randomUUID();

    await expect(ask(` ${email.toUpperCase()} `, attemptId)).resolves.toBe("sent");

    expect(mail.sent).toHaveLength(1);
    // It may be somebody else's inbox, so it names nobody.
    expect(JSON.stringify(mail.sent)).not.toContain("Ava");

    const sent = { address: email, attemptId, code: codeAt(email) };

    await expect(pass({ ...sent, isSharedDevice: null })).resolves.toStrictEqual({
      status: "askDevice",
    });

    // Tapped twice, it opens once.
    const both = await Promise.all([pass(sent), pass(sent)]);

    expect(both.map(({ status }) => status).toSorted()).toStrictEqual(["gone", "ready"]);

    const ready = both.find((answer) => answer.status === "ready");
    const endsAt = ready?.status === "ready" ? ready.endsAt.getTime() : 0;

    expect(Math.round((endsAt - Date.now()) / MS_PER_DAY)).toBe(OWN_DEVICE_DAYS);

    await expect(whoIsIn()).resolves.toStrictEqual({
      kind: "student",
      schoolIds: [world.home.schoolId],
    });

    await expect(askSchool(seeClassKeys, { classId: world.home.classId })).resolves.toStrictEqual({
      status: "notFound",
    });
  });

  it("is told the same of an address no school has, a parent's and a teacher's", async () => {
    const { mother, mathTeacher } = world.accounts;

    const others = [
      `${randomUUID()}@example.com`,
      mother.email.toLowerCase(),
      mathTeacher.email.toLowerCase(),
    ];

    const walk = async (address: string) => {
      const attemptId = randomUUID();
      const said: string[] = [await ask(address, attemptId)];
      const code = wrongFor(codeAt(address));

      for (let at = 0; at <= TRIES; at += 1) {
        // oxlint-disable-next-line no-await-in-loop -- One guess after another.
        said.push((await pass({ address, attemptId, code })).status);
      }

      for (let at = 0; at < CODES_A_DAY; at += 1) {
        // oxlint-disable-next-line no-await-in-loop -- One after another.
        said.push(await ask(address, randomUUID()));
      }

      return said;
    };

    const known = await walk(email);

    expect(known).toStrictEqual([
      "sent",
      "wrong",
      "wrong",
      "wrong",
      "wrong",
      "gone",
      "gone",
      ...Array.from({ length: CODES_A_DAY - 1 }, () => "sent"),
      "tooMany",
    ]);

    for (const address of others) {
      // oxlint-disable-next-line no-await-in-loop -- One after another.
      await expect(walk(address)).resolves.toStrictEqual(known);

      expect(mail.to(address)).toStrictEqual([]);
    }

    await expect(ask("Ava", randomUUID())).resolves.toBe("unreadable");

    // No address is kept where codes are.
    await expect(
      db.$count(
        tables.verifications,
        matching.verifications({ identifier: { like: `%${email}%` } }),
      ),
    ).resolves.toBe(0);
  });

  it("stops guesses sent all at once, and keeps the code of whoever else asked", async () => {
    const own = await getCode(email);
    const guessed = await getCode(email);
    const wrong = { ...guessed, code: wrongFor(guessed.code) };

    const tried = await Promise.all(Array.from({ length: TRIES * 3 }, () => pass(wrong)));

    expect(tried.filter(({ status }) => status === "wrong")).toHaveLength(TRIES - 1);

    await expect(pass(guessed)).resolves.toStrictEqual({ status: "gone" });
    await expect(pass(own)).resolves.toMatchObject({ status: "ready" });
  });

  it("never opens a family's page with it, nor a student's with a family's code", async () => {
    await expect(
      askAtFamilyDoor({ address: email, attemptId: randomUUID() }),
    ).resolves.toStrictEqual({ status: "sent" });

    await flush();

    expect(mail.to(email)).toStrictEqual([]);

    // A grown-up who studies at one school, and whose child is at another.
    const shared = world.accounts.mother.email.toLowerCase();
    await write(world.stranger, shared);
    const asStudent = await getCode(shared);
    const attemptId = randomUUID();
    await askAtFamilyDoor({ address: shared, attemptId });
    await flush();
    const asFamily = { address: shared, attemptId, code: codeAt(shared) };

    await expect(pass(asFamily)).resolves.toStrictEqual({ status: "gone" });

    await expect(passFamilyDoor({ ...asStudent, joinsAccount: false })).resolves.toStrictEqual({
      status: "gone",
    });

    await expect(pass(asStudent)).resolves.toMatchObject({ status: "ready" });

    await expect(whoIsIn()).resolves.toStrictEqual({
      kind: "student",
      schoolIds: [world.stranger.schoolId],
    });
  });

  it("never shares an address with a parent, whichever record or link would bring the two together", async () => {
    const [classmateId = ""] = world.others.classmate.ids;
    const { personId, schoolId } = world.home;
    const shared = world.accounts.mother.email.toLowerCase();
    // A second record of the child, before anybody knew it was hers.
    await write({ ...world.home, personId: classmateId }, shared);
    await pass(await getCode(shared));
    const theirs = await vi.mocked(headers)();
    const asOffice = <T>(run: () => Promise<T>) => asAccount(world.accounts.office, run);

    await expect(
      asOffice(() => changeSchool(joinPeople, { otherId: classmateId, personId })),
    ).resolves.toMatchObject({ reason: "sharedEmail", status: "refused" });

    const mother = foundRow(
      await world.within((client) =>
        client.query.guardians.findFirst({ where: { childId: personId, maySee: true } }),
      ),
    );

    const custody = { getsMessages: true, mayPickUp: false, maySee: true, relation: "mother" };

    await expect(
      asOffice(() =>
        changeSchool(addGuardian, {
          ...custody,
          adult: { id: mother.adultId },
          personId: classmateId,
        }),
      ),
    ).resolves.toMatchObject({ reason: "sharedEmail", status: "refused" });

    // However the two came together, her page opens to neither, by address or by a message's link.
    await workInSchool(schoolId, ({ db: client }) =>
      client
        .insert(tables.guardians)
        .values({ ...custody, adultId: mother.adultId, childId: classmateId }),
    );

    signOutOfSchool();
    const attemptId = randomUUID();
    await askAtFamilyDoor({ address: shared, attemptId });
    await flush();
    const code = codeAt(shared);

    await expect(
      passFamilyDoor({ address: shared, attemptId, code, joinsAccount: false }),
    ).resolves.toStrictEqual({ status: "gone" });

    await askFamilyCode(world.link);

    await expect(
      passFamilyCode({ code: codeAt(shared), joinsAccount: false, link: world.link }),
    ).resolves.toStrictEqual({ status: "notFound" });

    // Where nobody is there to choose, the student's goes, and whoever is in with it is out.
    await workInSchool(schoolId, ({ db: client }) => dropSharedEmails(client, classmateId));
    signOutOfSchool();
    vi.mocked(headers).mockResolvedValue(theirs);

    await expect(whoIsIn()).resolves.toBeNull();
  });

  it("picks between two schools with the same code, and never one that isn't theirs", async () => {
    await write(world.stranger, email);
    const sent = await getCode(email);

    expect(mail.to(email)).toHaveLength(1);

    const asked = await pass({ ...sent, isSharedDevice: null });

    expect(asked).toMatchObject({
      schools: [{ id: world.stranger.schoolId }, { id: world.home.schoolId }],
      status: "pickSchool",
    });

    const picked = { ...sent, schoolId: world.stranger.schoolId };

    await expect(pass({ ...picked, isSharedDevice: null })).resolves.toStrictEqual({
      status: "askDevice",
    });

    await expect(pass(picked)).resolves.toMatchObject({ status: "ready" });
    await expect(whoIsIn()).resolves.toMatchObject({ schoolIds: [world.stranger.schoolId] });

    signOutOfSchool();
    const forged = await getCode(email);

    await expect(pass({ ...forged, schoolId: world.sibling.schoolId })).resolves.toStrictEqual({
      status: "gone",
    });
  });

  it("waits for an adult who's signed in here to log out, with the code still good", async () => {
    const sent = await getCode(email);
    const { mathTeacher } = world.accounts;
    await signInToSchool(mathTeacher);

    await expect(pass(sent)).resolves.toStrictEqual({
      name: mathTeacher.name,
      status: "adultSignedIn",
    });

    signOutOfSchool();

    await expect(pass(sent)).resolves.toMatchObject({ status: "ready" });
  });

  it("is out at once when the school takes the address off, or gives it to somebody else", async () => {
    const { classmate } = world.others;
    const [classmateId = ""] = classmate.ids;
    const late = await getCode(email);
    await pass(await getCode(email));
    const theirs = await vi.mocked(headers)();

    await expect(saveAs(classmateId, email)).resolves.toMatchObject({
      reason: "emailTaken",
      status: "refused",
    });

    await expect(saveAs(world.home.personId, "")).resolves.toMatchObject({ status: "ready" });

    signOutOfSchool();
    vi.mocked(headers).mockResolvedValue(theirs);

    await expect(whoIsIn()).resolves.toBeNull();

    signOutOfSchool();

    await expect(pass(late)).resolves.toStrictEqual({ status: "gone" });

    await expect(saveAs(classmateId, email)).resolves.toMatchObject({ status: "ready" });

    signOutOfSchool();
    await pass(await getCode(email));

    const [session] = await db.query.schoolSessions.findMany({
      where: { personId: { in: [classmateId, world.home.personId] } },
    });

    expect(session?.personId).toBe(classmateId);
  });

  it("gives an address to one of two students the office writes it on at the same moment", async () => {
    const [classmateId = ""] = world.others.classmate.ids;
    const shared = `new-${randomUUID()}@uni.example`;

    const both = await Promise.all([
      saveAs(classmateId, shared),
      saveAs(world.homeElsewhere.personId, shared),
    ]);

    expect(both.map(({ status }) => status).toSorted()).toStrictEqual(["ready", "refused"]);
  });

  it("is out when they leave, when their year is closed and when the school leaves", async () => {
    const { enrollmentId, schoolId, yearId } = world.home;

    const setYear = (state: "closed" | "open") =>
      workInSchool(schoolId, ({ db: client }) =>
        client.update(tables.schoolYears).set({ state }).where(eq(tables.schoolYears.id, yearId)),
      );

    const ways = [
      {
        leave: () => leaveClass(world.home),
        putBack: () =>
          workInSchool(schoolId, ({ db: client }) =>
            client
              .update(tables.enrollments)
              .set({ endsOn: null })
              .where(eq(tables.enrollments.id, enrollmentId)),
          ),
      },
      { leave: () => setYear("closed"), putBack: () => setYear("open") },
      { leave: () => endPlan([schoolId, world.townId], 400), putBack: async () => null },
    ];

    for (const { leave, putBack } of ways) {
      signOutOfSchool();
      // oxlint-disable-next-line no-await-in-loop -- Each is another day.
      const late = await getCode(email);

      // oxlint-disable-next-line no-await-in-loop -- The same.
      await expect(pass(await getCode(email))).resolves.toMatchObject({ status: "ready" });

      // oxlint-disable-next-line no-await-in-loop -- The same.
      await leave();

      // oxlint-disable-next-line no-await-in-loop -- The same.
      await expect(whoIsIn()).resolves.toBeNull();

      signOutOfSchool();
      mail.sent.length = 0;

      // oxlint-disable-next-line no-await-in-loop -- The same.
      await expect(pass(late)).resolves.toStrictEqual({ status: "gone" });
      // oxlint-disable-next-line no-await-in-loop -- The same.
      await expect(ask(email, randomUUID())).resolves.toBe("sent");

      expect(mail.sent).toStrictEqual([]);

      // oxlint-disable-next-line no-await-in-loop -- The same.
      await putBack();
    }
  });

  it("gets into the record they're kept under, until the two are taken apart", async () => {
    const [classmateId = ""] = world.others.classmate.ids;
    const both = { otherId: world.home.personId, personId: classmateId };
    const asOffice = <T>(run: () => Promise<T>) => asAccount(world.accounts.office, run);

    await expect(asOffice(() => changeSchool(joinPeople, both))).resolves.toMatchObject({
      status: "ready",
    });

    signOutOfSchool();

    await expect(pass(await getCode(email))).resolves.toMatchObject({ status: "ready" });

    const theirs = await vi.mocked(headers)();

    const session = foundRow(
      await db.query.schoolSessions.findFirst({ where: { personId: classmateId } }),
    );

    expect(session.emailId).not.toBeNull();

    await expect(asOffice(() => changeSchool(splitPeople, both))).resolves.toMatchObject({
      status: "ready",
    });

    signOutOfSchool();
    vi.mocked(headers).mockResolvedValue(theirs);

    await expect(whoIsIn()).resolves.toBeNull();
  });
});
