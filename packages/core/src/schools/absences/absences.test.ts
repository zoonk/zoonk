import { type Filter, eq, foundRow, matching, tables } from "@zoonk/db";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { addPerson } from "../_test-utils/add-person";
import { type SchoolWorld, makeSchoolWorld } from "../_test-utils/school-world";
import { type SchoolsDb } from "../access/in-schools";
import { askByLink, changeByLink } from "../access/run-by-link";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { seal } from "../access/seal";
import { workInSchool } from "../access/work-in-school";
import { type Roll, seeRoll } from "../attendance/see-roll";
import { takeAttendance } from "../attendance/take-attendance";
import { askFamilyCode } from "../families/family-code";
import { listChildren } from "../families/list-children";
import { listQuestions } from "../families/list-questions";
import { type Sent, makeFakeChannel } from "../messages/_test-utils/fake-channel";
import { runSchoolWork } from "../messages/_test-utils/run-school-work";
import { seeAnswerFile } from "../messages/answer-files";
import { answerMessage } from "../messages/answer-message";
import { readTries } from "../messages/delivery-tries";
import { signAnswerFile } from "../messages/message-files";
import { openMessage, stopMessages } from "../messages/open-message";
import { type SendingChannel } from "../messages/plan-delivery";
import { receiveEvents } from "../messages/receive-events";
import { seeMessage } from "../messages/see-message";
import { seeThread } from "../messages/see-thread";
import { stopByLink } from "../messages/stop-by-link";
import { stopContact } from "../people/family";
import { yearRulesSchema } from "../places/year-schema";
import { readDeliveryLink } from "../sessions/delivery-link";
import { toJson } from "../work/to-json";
import { readStory } from "./absence-story";
import { announceAbsence, takeBackAbsence } from "./announce-absence";
import { seeAbsences } from "./list-absences";
import { callFamily, sayNoAnswer, sayWhatTheySaid, sayWhereTheyAre } from "./look-for-child";
import { seeSaidAway } from "./said-away";
import { seeAlarms } from "./see-alarms";
import { noteFamilyWords } from "./settle-absence";

const channels = vi.hoisted(() => ({ open: new Map() }));

vi.mock("../messages/channels/open-channels", () => ({ openChannels: () => channels.open }));

const TODAY = "2026-09-08";
const DONE = new Date("2026-09-08T13:45:00Z");
const SECOND = 1000;
const MINUTE = 60 * SECOND;
const DAY = 24 * 60 * MINUTE;

type Reason = "later" | "other" | "sick";

/** A day somebody excused because the child is sick. */
const EXCUSED = {
  absences: [{ reason: "sick", state: "announced" }],
  marks: [{ code: "excused" }],
};

const linkOf = ({ url }: Sent) => url.slice(url.indexOf("#") + 1);

const wait = (ms: number) => vi.setSystemTime(Date.now() + ms);

function answer(message: Sent | undefined, choice: string | null, words: string | null = null) {
  const link = message ? linkOf(message) : "";
  const deliveryId = readDeliveryLink(link, new Date())?.deliveryId ?? "";
  return changeByLink(link, answerMessage, { choice, deliveryId, words });
}

function look(message: Sent | undefined) {
  const link = message ? linkOf(message) : "";
  const deliveryId = readDeliveryLink(link, new Date())?.deliveryId ?? "";
  return askByLink(link, seeMessage, { deliveryId });
}

describe("an absence nobody explained", () => {
  let world: SchoolWorld;
  let motherId: string;
  let mail: ReturnType<typeof makeFakeChannel>;
  let texts: ReturnType<typeof makeFakeChannel>;

  const PHONE = "+15125550142";

  const atHome = <T>(run: (db: SchoolsDb) => Promise<T>) =>
    workInSchool(world.home.schoolId, ({ db }) => run(db));

  const work = () => runSchoolWork(world.home.schoolId);
  const mailbox = () => world.accounts.mother.email;
  const titles = () => mail.sent.map(({ title }) => title);

  function open(...kinds: SendingChannel[]) {
    mail = makeFakeChannel("email");
    texts = makeFakeChannel("text", { canLookUp: true });

    channels.open = new Map(
      [mail, texts]
        .map(({ channel }) => channel)
        .filter(({ kind }) => kinds.includes(kind))
        .map((channel) => [channel.kind, channel]),
    );
  }

  /** What the mother's Today says of Ava. */
  async function readToday() {
    const children = await world.as("mother", () => askSchool(listChildren, {}));
    return children.status === "ready" ? children.data[0]?.today.state : null;
  }

  /** The first day she can still say Ava won't be there on. */
  async function readFirstDay() {
    const children = await world.as("mother", () => askSchool(listChildren, {}));
    return children.status === "ready" ? children.data[0]?.classDays[0] : null;
  }

  async function see(place: { day?: string; slot?: number } = {}) {
    const { classId } = world.home;
    const at = { classId, day: TODAY, ...place };
    const roll = await world.as("homeroom", () => askSchool(seeRoll, at));

    if (roll.status !== "ready") {
      throw new Error("No roll");
    }

    return roll.data;
  }

  /** The code an attendance already has beside Ava before anybody takes it. */
  async function startsAs(slot: number) {
    const { students } = await see({ slot });
    return students.find(({ name }) => name.short === "Ava")?.code;
  }

  /** The teacher's "Done", with Ava away or not. */
  async function sayAway(
    code: string | null,
    {
      day = TODAY,
      drawn,
      slot = 1,
      takenAt = new Date(),
    }: { day?: string; drawn?: Roll; slot?: number; takenAt?: Date } = {},
  ) {
    const { classId, enrollmentId } = world.home;
    const { revision, students } = drawn ?? (await see({ day, slot }));

    const taken = await world.as("homeroom", () =>
      changeSchool(takeAttendance, {
        by: world.staffId("homeroom"),
        classId,
        classSubjectId: null,
        day,
        marks: code ? [{ code, enrollmentId }] : [],
        seen: {
          marks: students.flatMap((student) =>
            student.code ? [{ code: student.code, enrollmentId: student.enrollmentId }] : [],
          ),
          revision,
          students: students.map((student) => student.enrollmentId),
        },
        slot,
        takenAt: takenAt.toISOString(),
      }),
    );

    expect(taken.status).toBe("ready");
  }

  const desk = () =>
    world.as("office", async () => {
      const seen = await askSchool(seeAbsences, { schoolId: world.home.schoolId });
      return seen.status === "ready" ? seen.data.absences : [];
    });

  const sayFound = async (
    words: string,
    { nth = 0, seen }: { nth?: number; seen?: number } = {},
  ) => {
    const waiting = await desk();
    const { absenceId = "", personId = "", steps = 0 } = waiting[nth] ?? {};
    const sent = { absenceId, personId, seen: seen ?? steps, words };
    return world.as("office", () => changeSchool(sayWhereTheyAre, sent));
  };

  const hearsOf = (relation: string) => ({
    childId: world.home.personId,
    getsMessages: true,
    maySee: true,
    relation,
  });

  /** Another adult who hears about Ava, by email. */
  const addAdult = (givenName: string, address: string) =>
    atHome((db) =>
      addPerson(db, {
        children: [hearsOf("father")],
        contacts: [{ address, channel: "email" }],
        givenName,
        searchName: givenName.toLowerCase(),
      }),
    );

  const removeAdult = (adult: { id: string } | null) =>
    atHome((db) =>
      db
        .delete(tables.schoolPeople)
        .where(eq(tables.schoolPeople.id, adult?.id ?? ""))
        .returning()
        .then(foundRow),
    );

  /** Away and unexplained, with the question on its way to the family. */
  const send = async () => {
    await sayAway("unexcused");
    wait(2 * MINUTE);
    await work();
  };

  const readAll = async () => {
    const found = await atHome(async (db) => ({
      absences: await db.query.absences.findMany(),
      deliveries: await db.query.messageDeliveries.findMany({
        where: { message: { absenceId: { isNotNull: true } } },
        with: { message: true },
      }),
      dues: await db.query.schoolDues.findMany(),
      marks: await db.query.attendanceMarks.findMany({ with: { roll: true } }),
    }));

    if (!found) {
      throw new Error("No school");
    }

    return found;
  };

  /** The first copy of a message is due again, as when it couldn't leave. */
  const oweFirstCopy = async () => {
    const { deliveries } = await readAll();

    await atHome((db) =>
      db
        .insert(tables.schoolDues)
        .values([{ dueAt: new Date(), kind: "sendUrgent", rowId: deliveries[0]?.id ?? "" }]),
    );
  };

  /** Who the next look alarms, and what waits for the office then. */
  const lookAgain = async () => {
    const done = await work();
    return { alarmed: done?.alarmed, waiting: await desk() };
  };

  beforeAll(async () => {
    vi.useFakeTimers({ now: DONE, toFake: ["Date"] });
    world = await makeSchoolWorld();

    const guardian = await atHome((db) =>
      db.query.guardians
        .findFirst({ where: { childId: world.home.personId, maySee: true } })
        .then(foundRow),
    );

    motherId = guardian?.adultId ?? "";
    open("email");
  }, 60_000);

  beforeEach(() => {
    vi.useFakeTimers({ now: DONE, toFake: ["Date"] });
  });

  afterEach(async () => {
    await atHome(async (db) => {
      await db
        .delete(tables.schoolMessages)
        .where(
          matching.schoolMessages({
            OR: [{ absenceId: { isNotNull: true } }, { threadId: { isNotNull: true } }],
          }),
        );

      await db.delete(tables.absences);
      await db.delete(tables.schoolDues);
      await db.delete(tables.attendanceRolls);
      await db.delete(tables.contacts).where(eq(tables.contacts.channel, "text"));
      await db.update(tables.contacts).set({ returnedAt: null, stoppedAt: null });

      await db
        .update(tables.guardians)
        .set({ getsMessages: true, maySee: true })
        .where(eq(tables.guardians.adultId, motherId));
    });

    open("email");
  });

  const addPhone = () =>
    atHome((db) =>
      db
        .insert(tables.contacts)
        .values({ address: PHONE, channel: "text", personId: motherId })
        .returning()
        .then(foundRow),
    );

  const announce = (
    startsOn: string,
    endsOn: string,
    { as = "mother", reason = "sick" }: { as?: "mother" | "office"; reason?: Reason } = {},
  ) =>
    world.as(as, () =>
      changeSchool(announceAbsence, {
        endsOn,
        personId: world.home.personId,
        reason,
        startsOn,
        words: "",
      }),
    );

  /** How many the office reads of on Today, where the page that lists them opens from. */
  const countOnToday = async () => {
    const seen = await world.as("office", () =>
      askSchool(seeAlarms, { schoolId: world.home.schoolId }),
    );

    return seen.status === "ready" ? seen.data.waiting : null;
  };

  const listAwayDays = async () => {
    const { absences } = await readAll();
    return absences.map(({ day }) => day.toISOString().slice(0, 10)).toSorted();
  };

  it("reaches the one adult who may know within two minutes, naming the child, once", async () => {
    await sayAway("unexcused");
    await work();

    expect(mail.sent).toStrictEqual([]);

    wait(105 * SECOND);
    await Promise.all([work(), work()]);
    wait(MINUTE);
    await work();

    expect(mail.sent).toHaveLength(1);

    expect(mail.sent[0]).toMatchObject({
      address: mailbox(),
      school: "Riverside Middle School",
      title: "Ava isn’t at school today.",
      words: "What happened?",
    });

    // The father of this world may not hear about her.
    const { deliveries } = await readAll();

    expect(deliveries.map(({ personId, state }) => ({ personId, state }))).toStrictEqual([
      { personId: motherId, state: "sent" },
    ]);
  });

  it("tells nobody about a wrong tap put right a minute later", async () => {
    await sayAway("unexcused");
    wait(MINUTE);
    await sayAway(null);
    wait(MINUTE);
    await work();

    expect(mail.sent).toStrictEqual([]);
    await expect(readAll()).resolves.toMatchObject({ absences: [], dues: [] });
  });

  it("tells whoever was told that the child came in late, and nobody who wasn't", async () => {
    await sayAway("unexcused");
    wait(2 * MINUTE);
    await work();
    wait(10 * MINUTE);
    await sayAway("tardy");
    await work();

    expect(mail.sent.map(({ title }) => title)).toStrictEqual([
      "Ava isn’t at school today.",
      "Ava is at school now.",
    ]);

    // The first message's own page says what's so now.
    await expect(look(mail.sent[0])).resolves.toMatchObject({
      data: { choices: [], title: "Ava is at school now." },
    });
  });

  describe("with the worker killed", () => {
    it("before it wrote the message, writes one when it's back", async () => {
      await sayAway("unexcused");
      wait(2 * MINUTE);

      // Taken by a worker that died at once: nobody finished it, so it's due again after ten minutes.
      await atHome((db) =>
        db.update(tables.schoolDues).set({ dueAt: new Date(Date.now() + 10 * MINUTE), tries: 1 }),
      );

      await work();

      expect(mail.sent).toStrictEqual([]);

      wait(10 * MINUTE);
      await work();

      expect(mail.sent).toHaveLength(1);
    });

    it("after it wrote the message and before it sent, sends that one", async () => {
      await sayAway("unexcused");
      wait(2 * MINUTE);
      open();
      const { absences } = await readAll();
      const { tellAbsence } = await import("./tell-absence");
      const row = { rowId: absences[0]?.id ?? "", schoolId: world.home.schoolId };
      await tellAbsence(row);
      await tellAbsence(row);
      open("email");
      await work();

      expect(mail.sent).toHaveLength(1);
      await expect(readAll()).resolves.toMatchObject({ deliveries: [{ state: "sent" }] });
    });

    it("as it sent by a provider that can be asked, asks and never sends twice", async () => {
      await addPhone();
      open("email", "text");
      texts.next(PHONE, "diesAfter");
      await sayAway("unexcused");
      wait(2 * MINUTE);

      await expect(work()).resolves.toMatchObject({ died: ["Error: The worker was killed"] });

      wait(MINUTE);
      await work();

      expect(texts.sent).toHaveLength(1);
      expect(mail.sent).toStrictEqual([]);
      await expect(readAll()).resolves.toMatchObject({ deliveries: [{ state: "sent" }] });
    });

    it.each(["diesAfter", "diesBefore"] as const)(
      "as it sent (%s) by one that can't be asked, goes another way within a minute",
      async (how) => {
        await addPhone();
        open("email", "text");
        // A provider with no memory of what it took.
        texts.channel.lookUp = undefined;
        texts.next(PHONE, how);
        await sayAway("unexcused");
        wait(2 * MINUTE);
        await work();
        wait(MINUTE);
        await work();

        expect(texts.sent).toHaveLength(how === "diesAfter" ? 1 : 0);
        expect(mail.sent).toHaveLength(1);
      },
    );

    it("with no other way left, leaves it for the office to call", async () => {
      mail.next(mailbox(), "diesBefore");
      await sayAway("unexcused");
      wait(2 * MINUTE);
      await work();
      wait(MINUTE);
      await work();

      expect(mail.sent).toStrictEqual([]);

      const { deliveries, dues } = await readAll();

      expect(deliveries[0]?.state).toBe("unreached");
      expect(readTries(deliveries[0]?.tries)).toMatchObject([{ result: "unknown" }]);
      expect(dues).toStrictEqual([]);
    });
  });

  it("goes the next way when nobody opened it in 30 minutes, then is the office's", async () => {
    await addPhone();
    open("email", "text");
    await sayAway("unexcused");
    wait(2 * MINUTE);
    await work();

    expect([texts.sent.length, mail.sent.length]).toStrictEqual([1, 0]);

    wait(29 * MINUTE);
    await work();

    expect(mail.sent).toHaveLength(0);

    wait(MINUTE);
    await work();

    expect(mail.sent).toHaveLength(1);

    wait(30 * MINUTE);
    await work();

    await expect(readAll()).resolves.toMatchObject({ deliveries: [{ state: "unreached" }] });
  });

  it("isn't opened by a machine that fetches the link, only by somebody's touch", async () => {
    await addPhone();
    open("email", "text");
    await sayAway("unexcused");
    wait(2 * MINUTE);
    await work();

    await expect(look(texts.sent[0])).resolves.toMatchObject({
      data: { title: "Ava isn’t at school today." },
      status: "ready",
    });

    await expect(readAll()).resolves.toMatchObject({ deliveries: [{ openedAt: null }] });

    const link = texts.sent[0] ? linkOf(texts.sent[0]) : "";
    const deliveryId = readDeliveryLink(link, new Date())?.deliveryId ?? "";
    await changeByLink(link, openMessage, { deliveryId });
    wait(30 * MINUTE);
    await work();

    expect(mail.sent).toHaveLength(0);
  });

  it("is over with one tap: the teacher's attendance says why, and nobody else is asked", async () => {
    await sayAway("unexcused");
    wait(2 * MINUTE);
    await work();

    await expect(answer(mail.sent[0], "sick", "A fever since last night")).resolves.toStrictEqual({
      data: { next: "known" },
      status: "ready",
    });

    const { absences, marks } = await readAll();

    expect(absences).toMatchObject([{ reason: "sick", state: "explained" }]);
    expect(JSON.stringify(absences)).not.toContain("fever");
    expect(marks).toMatchObject([{ code: "excused", meaning: "excused", roll: { revision: 2 } }]);

    const roll = await world.as("homeroom", () =>
      askSchool(seeRoll, { classId: world.home.classId, day: TODAY }),
    );

    expect(roll).toMatchObject({
      data: {
        students: expect.arrayContaining([
          expect.objectContaining({
            told: { comesLater: false, words: "A fever since last night" },
          }),
        ]),
      },
    });
  });

  it("raises an alarm when the family didn't know: the office, then everyone, until someone writes where", async () => {
    await sayAway("unexcused");
    wait(2 * MINUTE);
    await work();

    await expect(answer(mail.sent[0], "unknown")).resolves.toStrictEqual({
      data: { next: "looking" },
      status: "ready",
    });

    const { alarmed: first } = await work();

    expect(first).toStrictEqual([world.staffId("office")]);

    wait(5 * MINUTE);
    const { alarmed: next } = await work();

    expect(new Set(next)).toStrictEqual(
      new Set(
        (["coordinator", "counselor", "office", "principal"] as const).map((who) =>
          world.staffId(who),
        ),
      ),
    );

    // Whoever taps an answer on a phone doesn't end it: a person at school does.
    await answer(mail.sent[0], "sick");

    await expect(readAll()).resolves.toMatchObject({ absences: [{ state: "alarm" }] });

    wait(5 * MINUTE);
    const { alarmed: again } = await work();

    expect(again).toHaveLength(4);

    // Her science teacher sees her walk in.
    await sayAway("tardy");
    wait(5 * MINUTE);
    const { alarmed: none } = await work();

    expect(none).toStrictEqual([]);

    const { absences } = await readAll();

    expect(absences).toMatchObject([{ state: "closed" }]);
    expect(readStory(absences[0]?.story).at(-1)).toMatchObject({ step: "here" });
  });

  it("names a caller to the family only once somebody at school said they're calling", async () => {
    await sayAway("unexcused");
    wait(2 * MINUTE);
    await work();
    await answer(mail.sent[0], "unknown");

    // She'd wait for a call nobody is making.
    await expect(look(mail.sent[0])).resolves.toMatchObject({
      data: { calledBy: null, state: "alarm" },
    });

    const [waiting] = await desk();
    const { absenceId = "", personId = "" } = waiting ?? {};

    await world.as("office", () =>
      changeSchool(callFamily, { absenceId, adultId: motherId, personId }),
    );

    await expect(look(mail.sent[0])).resolves.toMatchObject({
      data: { calledBy: "Olga Rossi", state: "alarm" },
    });

    await world.as("office", () =>
      changeSchool(sayNoAnswer, { absenceId, adultId: motherId, personId }),
    );

    await expect(look(mail.sent[0])).resolves.toMatchObject({
      data: { calledBy: null, state: "alarm" },
    });
  });

  describe("with the mark changed to a reason, by somebody who didn't see the child", () => {
    it("leaves an alarm as it is, and tells nobody the child is at school", async () => {
      await sayAway("unexcused");
      wait(2 * MINUTE);
      await work();
      await answer(mail.sent[0], "unknown");
      await sayAway("excused");
      wait(5 * MINUTE);

      const { alarmed } = await work();

      expect(alarmed).not.toStrictEqual([]);
      expect(titles()).toStrictEqual(["Ava isn’t at school today."]);
      await expect(readAll()).resolves.toMatchObject({ absences: [{ state: "alarm" }] });

      // Then a class has her in the room.
      await sayAway("tardy");
      await work();

      expect(titles().at(-1)).toBe("Ava is at school now.");
      await expect(readAll()).resolves.toMatchObject({ absences: [{ state: "closed" }] });
    });

    it("stops asking the family, sends nothing, and asks on when it was a wrong tap", async () => {
      await addPhone();
      open("email", "text");
      await sayAway("unexcused");
      wait(2 * MINUTE);
      await work();
      await sayAway("excused");
      wait(31 * MINUTE);
      await work();

      expect([texts.sent.length, mail.sent.length]).toStrictEqual([1, 0]);
      await expect(readAll()).resolves.toMatchObject({ absences: [{ state: "explained" }] });

      await sayAway("unexcused");
      await work();

      expect(titles()).toStrictEqual(["Ava isn’t at school today."]);
      await expect(readAll()).resolves.toMatchObject({ absences: [{ state: "asked" }] });
    });

    it("tells whoever was asked when the child comes in after all", async () => {
      await send();
      await sayAway("excused");
      wait(10 * MINUTE);
      await sayAway("tardy");
      await work();

      expect(titles()).toStrictEqual(["Ava isn’t at school today.", "Ava is at school now."]);
      await expect(readAll()).resolves.toMatchObject({ absences: [{ state: "closed" }] });
    });

    it("asks nobody when it's changed before the question left", async () => {
      await sayAway("unexcused");
      wait(MINUTE);
      await sayAway("excused");
      wait(MINUTE);
      await work();

      expect(titles()).toStrictEqual([]);
      await expect(readAll()).resolves.toMatchObject({ absences: [], dues: [] });
    });
  });

  it("tells everyone at once when nobody in the office has a way in yet", async () => {
    const where = { personId: world.staffId("office") } satisfies Filter<"schoolLogins">;
    const logins = await atHome((db) => db.query.schoolLogins.findMany({ where }));
    await atHome((db) => db.delete(tables.schoolLogins).where(matching.schoolLogins(where)));

    await sayAway("unexcused");
    wait(2 * MINUTE);
    await work();
    await answer(mail.sent[0], "unknown");
    const { alarmed } = await work();

    await atHome((db) =>
      db
        .insert(tables.schoolLogins)
        .values((logins ?? []).map(({ personId, userId }) => ({ personId, userId }))),
    );

    expect(new Set(alarmed)).toStrictEqual(
      new Set(
        (["coordinator", "counselor", "principal"] as const).map((who) => world.staffId(who)),
      ),
    );
  });

  it("tells the office once that somebody wrote, and goes on asking the child's other adults", async () => {
    const other = "nora@example.com";

    const adult = await atHome((db) =>
      addPerson(db, {
        children: [hearsOf("grandmother")],
        contacts: [
          { address: PHONE, channel: "text" },
          { address: other, channel: "email" },
        ],
        givenName: "Nora",
        searchName: "nora",
      }),
    );

    open("email", "text");
    await send();
    const [toMother] = mail.to(mailbox());
    await answer(toMother, null, "I don't know where she is");

    // The first who answer for the school, as with an alarm, and nothing rings.
    await expect(work()).resolves.toMatchObject({ alarmed: [], toRead: [world.staffId("office")] });

    // More words, and time, say it to nobody again.
    await answer(toMother, null, "Her phone is off");
    wait(31 * MINUTE);

    await expect(work()).resolves.toMatchObject({ toRead: [] });

    // Her grandmother didn't open hers, so she's asked the next way.
    expect([texts.to(PHONE).length, mail.to(other).length]).toStrictEqual([1, 1]);
    expect(mail.to(mailbox())).toHaveLength(1);

    // And what she knows still counts.
    await expect(answer(mail.to(other)[0], "unknown")).resolves.toMatchObject({
      data: { next: "looking" },
    });

    await expect(work()).resolves.toMatchObject({ alarmed: [world.staffId("office")] });

    await atHome((db) =>
      db
        .delete(tables.schoolPeople)
        .where(eq(tables.schoolPeople.id, adult?.id ?? ""))
        .returning()
        .then(foundRow),
    );
  });

  it("stays open for a person to read when the family only wrote, and asks whoever wrote nothing more", async () => {
    await addPhone();
    open("email", "text");
    await sayAway("unexcused");
    wait(2 * MINUTE);
    await work();
    await answer(texts.sent[0], null, "I don't know where she is");
    wait(31 * MINUTE);
    await work();

    // Her other address isn't tried: she said something.
    expect(mail.sent).toStrictEqual([]);

    await expect(desk()).resolves.toMatchObject([
      { heard: [{ words: "I don't know where she is" }], state: "toRead" },
    ]);

    // Still there the day after, and gone once a person closes it.
    wait(24 * 60 * MINUTE);
    const [left] = await desk();

    expect(left).toMatchObject({ state: "toRead" });

    await sayFound("With her aunt");

    await expect(desk()).resolves.toStrictEqual([]);
  });

  describe("once what a family heard isn't so anymore", () => {
    const AWAY = "Ava isn’t at school today.";
    const HERE = "Ava is at school now.";
    const WRONG = "We were wrong: Ava isn’t at school.";

    it("says an arrival was wrong, once, and asks again", async () => {
      await send();
      await sayAway(null);
      await work();
      await sayAway("unexcused");
      wait(2 * MINUTE);
      await work();
      await work();

      expect(titles()).toStrictEqual([AWAY, HERE, WRONG]);
      await expect(desk()).resolves.toMatchObject([{ state: "sent" }]);

      // What says she arrived doesn't say so anymore, and what's asked now can be answered.
      await expect(look(mail.sent[1])).resolves.toMatchObject({ data: { title: WRONG } });

      await expect(answer(mail.sent[2], "unknown")).resolves.toMatchObject({
        data: { next: "looking" },
      });
    });

    it("rings again at once when it had been an alarm, and tells nobody of a wrong tap put right", async () => {
      await send();
      await answer(mail.sent[0], "unknown");
      await work();
      await sayAway(null);
      await sayAway("unexcused");

      await expect(work()).resolves.toMatchObject({ alarmed: [world.staffId("office")] });
      await expect(desk()).resolves.toMatchObject([{ state: "alarm" }]);

      const { absences } = await readAll();

      expect(readStory(absences[0]?.story).map(({ step }) => step)).toStrictEqual([
        "away",
        "answered",
        "alarm",
        "told",
        "here",
        "away",
        "alarm",
        "told",
      ]);
    });

    it("says it was wrong also when the school knows why the child is away", async () => {
      await send();
      await sayAway(null);
      await work();
      await sayAway("excused");
      wait(2 * MINUTE);
      await work();

      expect(titles()).toStrictEqual([AWAY, HERE, WRONG]);
      await expect(desk()).resolves.toStrictEqual([]);
    });

    it("tells whoever heard, also after 30 minutes unopened or once the office found the child", async () => {
      const father = await addAdult("Dan", "dan@example.com");
      await send();
      wait(31 * MINUTE);
      await work();
      await answer(mail.to("dan@example.com")[0], "unknown");
      await work();
      await sayFound("On the bus");

      // Her teacher's attendance still has her away, and says where she is.
      await expect(see()).resolves.toMatchObject({
        students: expect.arrayContaining([
          expect.objectContaining({ code: "unexcused", found: { words: "On the bus" } }),
        ]),
      });

      await sayAway("tardy");
      await work();

      expect(mail.to(mailbox()).map(({ title }) => title)).toStrictEqual([AWAY, HERE]);
      expect(mail.to("dan@example.com").map(({ title }) => title)).toStrictEqual([AWAY, HERE]);

      await removeAdult(father);
    });

    it("tells whom a call reached, and nobody whose right to hear ended", async () => {
      const [father, uncle] = [
        await addAdult("Dan", "dan@example.com"),
        await addAdult("Ned", "ned@example.com"),
      ];

      mail.next("dan@example.com", { result: "refused" });
      await send();

      expect(mail.to("dan@example.com")).toStrictEqual([]);

      const [waiting] = await desk();
      const { absenceId = "", personId = "", steps = 0 } = waiting ?? {};

      await expect(
        world.as("office", () =>
          changeSchool(sayWhatTheySaid, {
            absenceId,
            adultId: father?.id ?? "",
            personId,
            said: "unknown",
            seen: steps,
          }),
        ),
      ).resolves.toMatchObject({ status: "ready" });

      await atHome((db) =>
        db
          .update(tables.guardians)
          .set({ getsMessages: false, maySee: false })
          .where(eq(tables.guardians.adultId, uncle?.id ?? "")),
      );

      await sayAway("tardy");
      await work();

      expect(mail.to("dan@example.com").map(({ title }) => title)).toStrictEqual([HERE]);
      expect(mail.to("ned@example.com").map(({ title }) => title)).toStrictEqual([AWAY]);

      await removeAdult(father);
      await removeAdult(uncle);
    });
  });

  describe("over two days", () => {
    const TOMORROW = "2026-09-09";

    it("raises today's alarm while yesterday's is open, and closing yesterday's leaves it", async () => {
      await send();
      await answer(mail.sent[0], "unknown");
      await work();
      wait(DAY);
      await sayAway("unexcused", { day: TOMORROW });
      wait(2 * MINUTE);
      await work();
      await answer(mail.sent[1], "unknown");

      await expect(work()).resolves.toMatchObject({ alarmed: [world.staffId("office")] });
      await expect(desk()).resolves.toMatchObject([{ day: TOMORROW }, { day: TODAY }]);

      await sayFound("At home yesterday", { nth: 1 });

      await expect(desk()).resolves.toMatchObject([{ day: TOMORROW, state: "alarm" }]);
    });

    it("ends an alarm from yesterday when a class sees the child, and says nothing false of yesterday", async () => {
      await send();
      await answer(mail.sent[0], "unknown");
      await work();
      wait(DAY);
      await sayAway(null, { day: TOMORROW });
      await work();

      expect(titles()).toStrictEqual(["Ava isn’t at school today."]);
      await expect(desk()).resolves.toStrictEqual([]);
    });

    it("says the day of what's read later, and an answer then rings nowhere and waits for the office", async () => {
      await send();
      wait(DAY);

      const questions = await world.as("mother", () => askSchool(listQuestions, {}));

      expect(questions).toMatchObject({
        data: [
          {
            children: [{ name: "Ava" }],
            choices: [{ key: "sick" }, { key: "unknown" }],
            title: "Tuesday: Ava wasn’t at school.",
          },
        ],
      });

      await expect(answer(mail.sent[0], "unknown")).resolves.toMatchObject({
        data: { next: "known" },
      });

      await expect(work()).resolves.toMatchObject({
        alarmed: [],
        toRead: [world.staffId("office")],
      });

      await expect(desk()).resolves.toMatchObject([
        { day: TODAY, heard: [{ choice: "unknown" }], state: "toRead" },
      ]);
    });

    it("sends what was left from yesterday with its day, after quiet hours", async () => {
      await sayAway("unexcused");
      wait(2 * MINUTE);
      open();
      await work();
      open("email");

      await atHome((db) =>
        db.update(tables.messageDeliveries).set({ state: "waiting", tries: [] }),
      );

      // 01:45 in Austin.
      wait(17 * 60 * MINUTE);
      await oweFirstCopy();

      await work();

      expect(titles()).toStrictEqual([]);

      wait(8 * 60 * MINUTE);
      await work();

      expect(titles()).toStrictEqual(["Tuesday: Ava wasn’t at school."]);
    });

    it("keeps a day nobody asked about in time on the office's list until somebody says why", async () => {
      wait(DAY);
      await sayAway("unexcused");
      await work();

      expect(titles()).toStrictEqual([]);
      await expect(desk()).resolves.toMatchObject([{ day: TODAY, state: "notAsked" }]);

      wait(3 * DAY);
      await sayFound("Her mother called: a fever");

      await expect(desk()).resolves.toStrictEqual([]);
    });
  });

  describe("in a school that takes attendance twice a day", () => {
    const [MORNING, AFTERNOON] = [1, 2];
    let before: object;

    const setSessions = (taken: object) =>
      atHome(async (db) => {
        const where = { id: world.home.yearId } satisfies Filter<"schoolYears">;
        const { rules } = foundRow(await db.query.schoolYears.findFirst({ where }));
        const saved = yearRulesSchema.parse(rules);
        before = saved.attendance.taken;

        await db
          .update(tables.schoolYears)
          .set({ rules: toJson({ ...saved, attendance: { ...saved.attendance, taken } }) })
          .where(matching.schoolYears(where));
      });

    beforeAll(() => setSessions([{ every: "session", sessionsADay: 2 }]));

    afterAll(() => setSessions(before));

    it("ends an alarm when the next class has the child in the room, and an earlier correction settles nothing", async () => {
      await send();
      await answer(mail.sent[0], "unknown");
      await work();

      // She's still missing, so the next attendance starts with her away.
      await expect(startsAs(AFTERNOON)).resolves.toBe("unexcused");

      await sayAway("unexcused", { slot: AFTERNOON });
      await sayAway(null, { slot: MORNING });

      await expect(desk()).resolves.toMatchObject([{ state: "alarm" }]);

      await sayAway(null, { slot: AFTERNOON });

      await expect(desk()).resolves.toStrictEqual([]);
    });

    it("rings at once for a child who was here and then isn't, and says until when", async () => {
      await sayAway(null, { slot: MORNING });
      wait(4 * 60 * MINUTE);
      await sayAway("unexcused", { slot: AFTERNOON });

      await expect(lookAgain()).resolves.toMatchObject({
        alarmed: [world.staffId("office")],
        waiting: [{ lastSeenAt: DONE.toISOString(), state: "alarm" }],
      });

      expect(titles()).toStrictEqual([]);

      wait(2 * MINUTE);
      await work();

      expect(titles()).toStrictEqual(["Ava was at school, and then wasn’t in class."]);
    });

    it("rings also when the attendance that had the child comes from a phone hours later", async () => {
      const drawn = await see({ slot: MORNING });
      wait(4 * 60 * MINUTE);
      await sayAway("unexcused", { slot: AFTERNOON });
      wait(2 * MINUTE);
      await work();
      const [known] = await desk();
      await sayAway(null, { drawn, slot: MORNING, takenAt: DONE });

      // Found out before anybody knew she had been here, so it ends nothing.
      await expect(sayFound("At home", { seen: known?.steps })).resolves.toMatchObject({
        reason: "isAlarm",
      });

      await expect(lookAgain()).resolves.toMatchObject({
        alarmed: [world.staffId("office")],
        waiting: [{ lastSeenAt: DONE.toISOString() }],
      });

      wait(2 * MINUTE);
      await work();

      expect(titles()).toStrictEqual([
        "Ava isn’t at school today.",
        "Ava was at school, and then wasn’t in class.",
      ]);
    });

    it("never starts the next attendance as excused because the child comes later", async () => {
      await send();
      await answer(mail.sent[0], "later");

      await expect(startsAs(AFTERNOON)).resolves.toBe("unexcused");
    });

    it("waits through the classes of two hours for a child who comes later, and then asks where they are", async () => {
      await announce(TODAY, TODAY, { as: "office", reason: "later" });
      // Why she isn't there yet, from the words beside her name. It doesn't say that she came.
      await sayAway("health-appointment", { slot: MORNING });
      wait(2 * MINUTE);
      await work();

      expect(titles()).toStrictEqual([]);
      await expect(desk()).resolves.toMatchObject([{ state: "later" }]);

      wait(60 * MINUTE);
      await sayAway("unexcused", { slot: AFTERNOON });
      wait(2 * MINUTE);
      await work();

      expect(titles()).toStrictEqual([]);

      wait(57 * MINUTE);
      await work();

      expect(titles()).toStrictEqual(["Ava isn’t at school today."]);
      await expect(desk()).resolves.toMatchObject([{ state: "sent" }]);
    });

    it("takes back every mark an illness excused once they're said to be on their way", async () => {
      await announce(TODAY, TODAY, { as: "office" });
      await sayAway("excused", { slot: MORNING });
      wait(60 * MINUTE);
      await sayAway("excused", { slot: AFTERNOON });
      await announce(TODAY, TODAY, { as: "office", reason: "later" });

      const { marks } = await readAll();

      expect(marks.map(({ code }) => code)).toStrictEqual(["unexcused", "unexcused"]);
      await expect(desk()).resolves.toMatchObject([{ state: "later" }]);
    });
  });

  it("tells a family nothing of a child who didn't have to come, since nobody saw them", async () => {
    await sayAway("not-expected");

    await expect(world.as("mother", () => askSchool(listChildren, {}))).resolves.toMatchObject({
      data: [{ today: { at: null, state: "unknown" } }],
    });
  });

  it("says nobody took attendance only once a child's class began, and not of one whose family said why", async () => {
    vi.setSystemTime(new Date(`${TODAY}T12:00:00Z`));

    await expect(readToday()).resolves.toBe("unknown");

    vi.setSystemTime(new Date(`${TODAY}T14:30:00Z`));

    await expect(readToday()).resolves.toBe("notTaken");

    wait(12 * 60 * MINUTE);

    await expect(readToday()).resolves.toBe("unknown");

    vi.setSystemTime(new Date(`${TODAY}T14:30:00Z`));
    await announce(TODAY, TODAY);

    await expect(readToday()).resolves.toBe("unknown");
  });

  it("offers a family today to say why until their child is at school or the day is over", async () => {
    // At six in the morning the school is quiet, and the day hasn't begun.
    vi.setSystemTime(new Date(`${TODAY}T11:00:00Z`));

    await expect(readFirstDay()).resolves.toBe(TODAY);

    vi.setSystemTime(new Date(`${TODAY}T15:00:00Z`));

    await sayAway("unexcused");

    await expect(readFirstDay()).resolves.toBe(TODAY);

    wait(MINUTE);
    await sayAway(null);

    await expect(readFirstDay()).resolves.toBe("2026-09-09");
  });

  it("says at night that the school day is over, so nobody reads that their child is still there", async () => {
    await expect(world.as("mother", () => askSchool(listChildren, {}))).resolves.toMatchObject({
      data: [{ today: { isOver: false } }],
    });

    wait(12 * 60 * MINUTE);

    await expect(world.as("mother", () => askSchool(listChildren, {}))).resolves.toMatchObject({
      data: [{ nextClassDay: TODAY, today: { day: TODAY, isOver: true } }],
    });

    await expect(readFirstDay()).resolves.toBe("2026-09-09");
  });

  it("takes back what an answer excused when it changes, and nothing a teacher decided since", async () => {
    await send();
    await answer(mail.sent[0], "sick");

    await expect(readAll()).resolves.toMatchObject({ marks: [{ code: "excused" }] });

    await answer(mail.sent[0], "later");

    await expect(readAll()).resolves.toMatchObject({
      absences: [{ reason: "later" }],
      marks: [{ code: "unexcused" }],
    });

    await answer(mail.sent[0], "sick");
    await sayAway("health-appointment");
    await answer(mail.sent[0], "later");

    await expect(readAll()).resolves.toMatchObject({ marks: [{ code: "health-appointment" }] });
  });

  it("counts the worse answer of two adults, until somebody at school settles it", async () => {
    const father = await addAdult("Dan", "dan@example.com");
    await send();
    await answer(mail.to(mailbox())[0], "sick", "A fever since last night");
    await answer(mail.to("dan@example.com")[0], null, "I don't know where she is");

    await expect(readAll()).resolves.toMatchObject({
      absences: [{ reason: null, state: "toRead" }],
      marks: [{ code: "unexcused" }],
    });

    await expect(desk()).resolves.toMatchObject([
      {
        heard: [
          { choice: "sick", name: "Maya Moss", words: "A fever since last night" },
          { choice: null, name: "Dan", words: "I don't know where she is" },
        ],
      },
    ]);

    await answer(mail.to("dan@example.com")[0], null, "Her phone is off");
    const [waiting] = await desk();

    expect(waiting?.heard.map(({ words }) => words)).toStrictEqual([
      "A fever since last night",
      "I don't know where she is",
      "Her phone is off",
    ]);

    await sayFound("With her grandmother");

    await expect(desk()).resolves.toStrictEqual([]);

    await removeAdult(father);
  });

  it("changes no attendance of a closed year, and the office reads what the family said", async () => {
    const year = await atHome((db) =>
      db.query.schoolYears.findFirst({ where: { id: world.home.yearId } }).then(foundRow),
    );

    await send();

    await atHome((db) =>
      db
        .update(tables.schoolYears)
        .set({ state: "closed" })
        .where(eq(tables.schoolYears.id, year?.id ?? ""))
        .returning()
        .then(foundRow),
    );

    await expect(answer(mail.sent[0], "sick", "A fever")).resolves.toMatchObject({
      status: "ready",
    });

    await expect(readAll()).resolves.toMatchObject({
      absences: [{ state: "toRead" }],
      marks: [{ code: "unexcused" }],
    });

    await atHome((db) =>
      db
        .update(tables.schoolYears)
        .set({ state: "open" })
        .where(eq(tables.schoolYears.id, year?.id ?? ""))
        .returning()
        .then(foundRow),
    );
  });

  it("goes the next way at once when a phone sends the message back", async () => {
    await addPhone();
    open("email", "text");
    await send();
    wait(MINUTE);
    const [text] = texts.sent;
    await receiveEvents([{ kind: "report", reference: text?.reference ?? "", result: "returned" }]);

    await expect(desk()).resolves.toMatchObject([{ state: "waiting" }]);

    await work();

    expect(titles()).toStrictEqual(["Ava isn’t at school today."]);
  });

  it("opens a doctor's note for the office, and tells the child's own teacher only that it came", async () => {
    await send();
    const [message] = mail.sent;
    const link = message ? linkOf(message) : "";
    const { deliveryId = "" } = readDeliveryLink(link, new Date()) ?? {};
    const pathname = `schools/${world.home.schoolId}/messages/${deliveryId}/note.webp`;
    const file = { pathname, proof: signAnswerFile({ deliveryId, pathname }) };

    await changeByLink(link, answerMessage, { choice: "sick", deliveryId, file, words: null });

    const { absences } = await readAll();
    const step = readStory(absences[0]?.story).findIndex((one) => one.file);

    const openNote = (who: "homeroom" | "office", which: "file" | "paper") => {
      const place = which === "file" ? step : 0;
      return world.as(who, () => askSchool(seeAnswerFile, { deliveryId, place, which }));
    };

    await expect(openNote("office", "paper")).resolves.toMatchObject({ data: { pathname } });
    await expect(openNote("office", "file")).resolves.toMatchObject({ data: { pathname } });

    await expect(openNote("homeroom", "paper")).resolves.toMatchObject({
      data: { pathname: null },
    });

    await expect(openNote("homeroom", "file")).resolves.toMatchObject({ data: { pathname: null } });

    await expect(
      world.as("homeroom", () => askSchool(seeThread, { deliveryId })),
    ).resolves.toMatchObject({
      data: { messages: [{ answer: { mayOpenPapers: false, papers: ["paper-0.webp"] } }] },
    });
  });

  it("puts words nobody can place beside the case, and settles nothing by them", async () => {
    await send();

    const note = (words: string) =>
      workInSchool(world.home.schoolId, ({ db, school }) =>
        noteFamilyWords({
          adultId: motherId,
          childId: world.home.personId,
          db,
          now: new Date(),
          school,
          words: seal(words),
        }),
      );

    await expect(note("She missed the bus")).resolves.toBe(true);
    await expect(work()).resolves.toMatchObject({ toRead: [world.staffId("office")] });

    await expect(desk()).resolves.toMatchObject([
      { heard: [{ isUnsure: true, words: "She missed the bus" }], state: "toRead" },
    ]);

    await answer(mail.sent[0], "sick");

    await expect(readAll()).resolves.toMatchObject({
      absences: [{ reason: "sick", state: "toRead" }],
    });

    await sayFound("At home");

    await expect(note("Thanks!")).resolves.toBe(false);

    // What's said after it was closed is read, and neither rings nor changes the attendance.
    await answer(mail.sent[0], null, "She's better now");
    await answer(mail.sent[0], "unknown");

    await expect(work()).resolves.toMatchObject({ alarmed: [] });
    await expect(desk()).resolves.toMatchObject([{ state: "toRead" }]);
    await expect(readAll()).resolves.toMatchObject({ marks: [{ code: "excused" }] });
  });

  it("keeps what a case came to when its story was deleted, whatever is saved after", async () => {
    await send();
    await answer(mail.sent[0], "unknown");
    await atHome((db) => db.update(tables.absences).set({ story: [] }));
    await sayAway(null);
    await sayAway("unexcused");
    await answer(mail.sent[0], "sick");

    await expect(readAll()).resolves.toMatchObject({ absences: [{ state: "alarm", story: [] }] });
    await expect(work()).resolves.toMatchObject({ alarmed: [] });
    await expect(desk()).resolves.toStrictEqual([]);
  });

  it("writes one row for each school day a family says ahead, and takes back the days they take back", async () => {
    // From Thursday to Tuesday, with a weekend in the middle.
    await expect(announce("2026-09-10", "2026-09-15")).resolves.toMatchObject({ status: "ready" });

    await expect(listAwayDays()).resolves.toStrictEqual([
      "2026-09-10",
      "2026-09-11",
      "2026-09-14",
      "2026-09-15",
    ]);

    await announce("2026-09-10", "2026-09-11");

    await expect(listAwayDays()).resolves.toStrictEqual(["2026-09-10", "2026-09-11"]);

    await expect(announce("2026-09-12", "2026-09-13")).resolves.toStrictEqual({
      reason: "noClasses",
      status: "refused",
    });
  });

  it("forgets the days after a child came back early, and asks about the first they're missing", async () => {
    const [WEDNESDAY, THURSDAY] = ["2026-09-09", "2026-09-10"];

    await announce("2026-09-15", "2026-09-16", { reason: "other" });
    await announce(TODAY, "2026-09-11", { as: "office" });
    await sayAway("excused");
    wait(DAY);
    await sayAway(null, { day: WEDNESDAY });

    // Next week's trip was said another time.
    await expect(listAwayDays()).resolves.toStrictEqual([
      TODAY,
      WEDNESDAY,
      "2026-09-15",
      "2026-09-16",
    ]);

    wait(DAY);
    await sayAway("unexcused", { day: THURSDAY });
    wait(2 * MINUTE);
    await work();

    expect(titles()).toStrictEqual(["Ava isn’t at school today."]);
    await expect(desk()).resolves.toMatchObject([{ day: THURSDAY }]);
  });

  it("asks about a child excused today, once yesterday's attendance says they had come back", async () => {
    const TOMORROW = "2026-09-09";

    await announce(TODAY, "2026-09-11", { as: "office" });
    await sayAway("excused");
    wait(DAY);
    await sayAway("excused", { day: TOMORROW });
    await sayAway(null);
    wait(2 * MINUTE);
    await work();

    expect(titles()).toStrictEqual(["Ava isn’t at school today."]);

    const { marks } = await readAll();

    expect(marks).toMatchObject([{ code: "unexcused" }]);
    await expect(listAwayDays()).resolves.toStrictEqual([TODAY, TOMORROW]);
  });

  it("keeps a trip that starts tomorrow when they only come later today", async () => {
    await announce("2026-09-09", "2026-09-11", { reason: "other" });
    await announce(TODAY, TODAY, { as: "office", reason: "later" });

    await expect(listAwayDays()).resolves.toStrictEqual([
      TODAY,
      "2026-09-09",
      "2026-09-10",
      "2026-09-11",
    ]);

    // What's said of one of its days ends the rest of it.
    await announce("2026-09-10", "2026-09-10");

    await expect(listAwayDays()).resolves.toStrictEqual([TODAY, "2026-09-09", "2026-09-10"]);
  });

  it("shows a family the days it said, and takes back those no class has counted yet", async () => {
    const { personId } = world.home;

    const takeBack = (startsOn: string, endsOn: string) =>
      world.as("mother", () => changeSchool(takeBackAbsence, { endsOn, personId, startsOn }));

    const listSaid = async () => {
      const children = await world.as("mother", () => askSchool(listChildren, {}));
      const all = children.status === "ready" ? children.data : [];
      return all.find(({ id }) => id === personId)?.saidAway;
    };

    await announce(TODAY, "2026-09-10");
    wait(MINUTE);
    await announce("2026-09-15", "2026-09-15");

    await expect(listSaid()).resolves.toStrictEqual([
      { canTakeBack: true, comesLater: false, endsOn: "2026-09-10", startsOn: TODAY },
      { canTakeBack: true, comesLater: false, endsOn: "2026-09-15", startsOn: "2026-09-15" },
    ]);

    await takeBack("2026-09-15", "2026-09-15");
    await sayAway("excused");
    await takeBack(TODAY, "2026-09-10");

    await expect(listSaid()).resolves.toStrictEqual([
      { canTakeBack: false, comesLater: false, endsOn: TODAY, startsOn: TODAY },
    ]);
  });

  const phoned = (reason: "later" | "sick", as: "homeroom" | "office" = "office", endsOn = TODAY) =>
    world.as(as, () =>
      changeSchool(announceAbsence, {
        endsOn,
        personId: world.home.personId,
        reason,
        startsOn: TODAY,
        words: "Her grandmother called",
      }),
    );

  const readAva = async () => {
    const { students } = await see();
    return students.find(({ personId }) => personId === world.home.personId);
  };

  const findCase = async () => {
    const [waiting] = await desk();
    return { absenceId: waiting?.absenceId ?? "", personId: waiting?.personId ?? "" };
  };

  const seeAlarm = async () => {
    const seen = await world.as("principal", () =>
      askSchool(seeAlarms, { schoolId: world.home.schoolId }),
    );

    return seen.status === "ready" ? seen.data.alarms : [];
  };

  const readAs = (who: "counselor" | "office") =>
    world.as(who, () => askSchool(seeAbsences, { schoolId: world.home.schoolId }));

  const call = async (adultId = motherId, as: "office" | "principal" = "office") => {
    const absence = await findCase();
    return world.as(as, () => changeSchool(callFamily, { ...absence, adultId }));
  };

  const rangOut = async () => {
    const absence = await findCase();

    return world.as("office", () => changeSchool(sayNoAnswer, { ...absence, adultId: motherId }));
  };

  type Said = "later" | "other" | "sick" | "unknown";

  /** How much of the first case somebody who opens it now reads. */
  const readSteps = async () => {
    const [waiting] = await desk();
    return waiting?.steps ?? 0;
  };

  const heard = async (
    said: Said,
    {
      as = "office",
      seen,
      words,
    }: { as?: "homeroom" | "office"; seen?: number; words?: string } = {},
  ) => {
    const absence = await findCase();
    const sent = { ...absence, adultId: motherId, said, seen: seen ?? (await readSteps()), words };
    return world.as(as, () => changeSchool(sayWhatTheySaid, sent));
  };

  describe("when the school calls the family", () => {
    it("never raises an alarm for a phone that rang out, and says who tried", async () => {
      await addPhone();
      await sayAway("unexcused");
      await call();

      await expect(desk()).resolves.toMatchObject([
        { calls: [{ adultId: motherId, isYou: true, name: "Olga Rossi" }] },
      ]);

      await expect(rangOut()).resolves.toMatchObject({ status: "ready" });

      await expect(desk()).resolves.toMatchObject([
        {
          calls: [],
          phones: [{ last: { at: DONE.toISOString(), by: "Olga Rossi", how: "noAnswer" } }],
          state: "waiting",
        },
      ]);

      await expect(seeAlarm()).resolves.toStrictEqual([]);
    });

    it("raises the alarm when they don't know, for everyone who answers for the school", async () => {
      await sayAway("unexcused");
      await call();

      await expect(heard("unknown", { as: "homeroom" })).resolves.toStrictEqual({
        status: "notFound",
      });

      await expect(seeAlarm()).resolves.toStrictEqual([]);

      await expect(heard("unknown")).resolves.toStrictEqual({
        data: { isAlarm: true },
        status: "ready",
      });

      await expect(seeAlarm()).resolves.toMatchObject([{ isTaken: false }]);

      const { alarmed } = await lookAgain();

      expect(alarmed).toStrictEqual([world.staffId("office")]);

      // The father doesn't know either: it's the same alarm, and no other answer ends it.
      await expect(heard("unknown")).resolves.toMatchObject({ status: "ready" });
      await expect(heard("sick")).resolves.toMatchObject({ reason: "isAlarm" });

      const { absences } = await readAll();
      const steps = readStory(absences[0]?.story).map(({ step }) => step);

      expect(absences).toMatchObject([{ state: "alarm" }]);
      expect(steps.filter((step) => step === "alarm")).toHaveLength(1);
    });

    it("rings for everyone again five minutes after a call nobody answered", async () => {
      await sayAway("unexcused");
      await heard("unknown");
      await work();
      await call();
      await rangOut();

      await expect(seeAlarm()).resolves.toMatchObject([{ isTaken: false }]);

      wait(5 * MINUTE);
      const { alarmed } = await lookAgain();

      expect(alarmed).toHaveLength(4);
    });

    it("lets one person call each adult, and a phone that rang out ends only its own call", async () => {
      const father = await addAdult("Dan", "dan@example.com");
      await sayAway("unexcused");
      await call();

      await expect(call(motherId, "principal")).resolves.toMatchObject({ reason: "onThePhone" });

      await call(father?.id, "principal");
      await rangOut();

      await expect(desk()).resolves.toMatchObject([
        { calls: [{ adultId: father?.id, isYou: false, personId: world.staffId("principal") }] },
      ]);

      await removeAdult(father);
    });

    it("tells everyone once a call that went past the next alert rings out", async () => {
      await sayAway("unexcused");
      await heard("unknown");
      await work();
      wait(4 * MINUTE);
      await call();
      wait(MINUTE);

      await expect(lookAgain()).resolves.toMatchObject({ alarmed: [] });

      wait(MINUTE);
      await rangOut();
      const { alarmed } = await lookAgain();

      expect(alarmed).toHaveLength(4);
    });

    it("never ends an alarm with an explanation somebody typed before it rang", async () => {
      await send();
      const seen = await readSteps();
      await answer(mail.sent[0], "unknown");
      const words = "The bus didn’t come";

      await expect(heard("other", { seen, words })).resolves.toMatchObject({ reason: "isAlarm" });
      await expect(seeAlarm()).resolves.toHaveLength(1);

      await sayFound("At the bus stop with her aunt", { seen });

      await expect(seeAlarm()).resolves.toStrictEqual([]);
    });

    it("keeps what the family wrote after the page was read, until somebody has read it", async () => {
      await send();
      const seen = await readSteps();
      await answer(mail.sent[0], null, "I don’t know where she is");

      await expect(heard("sick", { seen })).resolves.toMatchObject({ reason: "news" });
      await expect(sayFound("At school", { seen })).resolves.toMatchObject({ status: "ready" });
      await expect(desk()).resolves.toMatchObject([{ state: "toRead" }]);

      await heard("other", { words: "She was in the library" });

      await expect(desk()).resolves.toStrictEqual([]);
    });

    it("excuses the day of a child who's sick, also after words nobody had read yet", async () => {
      await send();
      await answer(mail.sent[0], null, "She has a fever");

      await expect(desk()).resolves.toMatchObject([{ state: "toRead" }]);

      await expect(heard("sick")).resolves.toMatchObject({ data: { isAlarm: false } });

      await expect(desk()).resolves.toStrictEqual([]);

      await expect(readAll()).resolves.toMatchObject(EXCUSED);
    });

    it("goes on waiting for a child who's on the way", async () => {
      await sayAway("unexcused");
      await heard("later");

      await expect(desk()).resolves.toMatchObject([{ state: "later" }]);
      await expect(readAll()).resolves.toMatchObject({ marks: [{ code: "unexcused" }] });
    });

    it("settles a day that's over by why, and never looks for a child because of it", async () => {
      await sayAway("unexcused");
      wait(DAY);

      await expect(heard("unknown")).resolves.toMatchObject({ reason: "wrongDays" });
      await expect(heard("later")).resolves.toMatchObject({ reason: "wrongDays" });
      await expect(heard("sick")).resolves.toMatchObject({ status: "ready" });
      await expect(desk()).resolves.toStrictEqual([]);
    });

    it("writes down nobody who doesn't hear about this child", async () => {
      await sayAway("unexcused");

      await expect(call(world.staffId("office"))).resolves.toMatchObject({ reason: "notFound" });
    });

    it("offers no answer to whoever may only read who's away", async () => {
      await sayAway("unexcused");

      await expect(readAs("office")).resolves.toMatchObject({ data: { mayAnswer: true } });
      await expect(readAs("counselor")).resolves.toMatchObject({ data: { mayAnswer: false } });
    });
  });

  describe("when a family phones the office", () => {
    it("starts the attendance with what it wrote, and asks no family where their child is", async () => {
      await expect(phoned("sick", "homeroom")).resolves.toStrictEqual({ status: "notFound" });
      await expect(phoned("sick")).resolves.toMatchObject({ status: "ready" });

      await expect(readAva()).resolves.toMatchObject({
        code: "excused",
        told: { comesLater: false, words: "Her grandmother called" },
      });

      await sayAway("excused");
      wait(2 * MINUTE);
      await work();

      expect(mail.sent).toStrictEqual([]);
    });

    it("settles a case the attendance opened a minute before, and excuses the day", async () => {
      await sayAway("unexcused");
      await phoned("sick");
      wait(2 * MINUTE);
      await work();

      expect(mail.sent).toStrictEqual([]);

      await expect(readAll()).resolves.toMatchObject(EXCUSED);
    });

    it("keeps what a mother answered this morning when she calls to say until when", async () => {
      await send();
      await answer(mail.sent[0], "sick");

      await expect(phoned("sick")).resolves.toMatchObject({ reason: "alreadyKnown" });

      await expect(phoned("sick", "office", "2026-09-10")).resolves.toMatchObject({
        status: "ready",
      });

      const { absences } = await readAll();
      const states = new Map(absences.map(({ day, state }) => [toIsoDay(day), state]));

      expect(states.get(TODAY)).toBe("explained");
      expect(states.get("2026-09-10")).toBe("announced");
    });

    it("never writes over an alarm", async () => {
      await send();
      await answer(mail.sent[0], "unknown");

      await expect(phoned("sick")).resolves.toMatchObject({ reason: "alreadyAsked" });
      await expect(readAll()).resolves.toMatchObject({ absences: [{ state: "alarm" }] });
    });

    it("waits for whoever comes later until a class has them, and never counts them as here", async () => {
      await phoned("later");

      await expect(desk()).resolves.toStrictEqual([]);

      await expect(readAva()).resolves.toMatchObject({
        code: "unexcused",
        told: { comesLater: true },
      });

      await sayAway("unexcused");
      wait(2 * MINUTE);
      await work();

      expect(mail.sent).toStrictEqual([]);
      await expect(desk()).resolves.toMatchObject([{ state: "later" }]);

      await expect(countOnToday()).resolves.toBe(1);

      await sayAway("tardy");

      await expect(desk()).resolves.toStrictEqual([]);
      await expect(countOnToday()).resolves.toBe(0);

      wait(2 * 60 * MINUTE);
      await work();

      expect(mail.sent).toStrictEqual([]);
    });

    it("asks the family two hours after a class began without whoever was coming later", async () => {
      await phoned("later");
      await sayAway("unexcused");
      wait(2 * MINUTE);
      await work();
      wait(117 * MINUTE);
      await work();

      expect(mail.sent).toStrictEqual([]);

      wait(2 * MINUTE);

      await expect(work()).resolves.toMatchObject({ alarmed: [], died: [] });

      expect(titles()).toStrictEqual(["Ava isn’t at school today."]);
      await expect(desk()).resolves.toMatchObject([{ state: "sent" }]);

      wait(DAY);

      await expect(desk()).resolves.toMatchObject([{ day: TODAY }]);
      await expect(countOnToday()).resolves.toBe(1);
    });

    it("waits two hours more each time they say later, and asks again after that", async () => {
      await send();
      await answer(mail.sent[0], "later");
      wait(60 * MINUTE);
      await work();
      await answer(mail.sent[0], "later");
      wait(61 * MINUTE);
      await work();
      wait(MINUTE);
      await work();

      expect(mail.sent).toHaveLength(1);

      wait(60 * MINUTE);
      await work();

      expect(titles()).toStrictEqual(["Ava isn’t at school today.", "Ava isn’t at school today."]);

      await answer(mail.sent[1], "sick");

      await expect(desk()).resolves.toStrictEqual([]);
      await expect(readAll()).resolves.toMatchObject({ marks: [{ code: "excused" }] });
    });

    it("looks for a child who was sick and is said to be on her way", async () => {
      await phoned("sick");
      await sayAway("excused");

      await expect(desk()).resolves.toStrictEqual([]);

      wait(60 * MINUTE);

      await expect(phoned("later")).resolves.toMatchObject({ status: "ready" });
      await expect(readAll()).resolves.toMatchObject({ marks: [{ code: "unexcused" }] });
      await expect(desk()).resolves.toMatchObject([{ state: "later" }]);

      await work();
      wait(121 * MINUTE);
      await work();

      expect(titles()).toStrictEqual(["Ava isn’t at school today."]);
    });

    it("looks for her also when it was her mother's answer that said she's sick", async () => {
      await send();
      await answer(mail.sent[0], "sick");

      await expect(phoned("later")).resolves.toMatchObject({ status: "ready" });
      await expect(readAll()).resolves.toMatchObject({ marks: [{ code: "unexcused" }] });
      await expect(desk()).resolves.toMatchObject([{ state: "later" }]);
    });

    it("saves nothing about a child a class has today, and says which class", async () => {
      await sayAway(null);

      await expect(phoned("sick", "office", "2026-09-10")).resolves.toStrictEqual({
        reason: "isHere",
        status: "refused",
      });

      await expect(listAwayDays()).resolves.toStrictEqual([]);

      const { personId } = world.home;
      const said = await world.as("office", () => askSchool(seeSaidAway, { personId }));

      expect(said).toMatchObject({ data: { here: { classId: world.home.classId, slot: 1 } } });

      await sayAway("unexcused");

      await expect(phoned("sick")).resolves.toMatchObject({ status: "ready" });
    });
  });

  it("keeps what a family says of a child a class has for somebody at school to read", async () => {
    await sayAway(null);

    await expect(announce(TODAY, "2026-09-10")).resolves.toStrictEqual({
      data: { next: "sent" },
      status: "ready",
    });

    // Nobody knows who's right, so the days after it are nobody's excuse.
    await expect(listAwayDays()).resolves.toStrictEqual([TODAY]);
    await expect(work()).resolves.toMatchObject({ toRead: [world.staffId("office")] });

    await expect(desk()).resolves.toMatchObject([
      {
        heard: [{ choice: "sick", until: "2026-09-10" }],
        here: { className: "6A", slot: 1 },
        state: "toRead",
      },
    ]);

    await expect(readAva()).resolves.toMatchObject({ code: null });
  });

  describe("on a link that went to an address of theirs", () => {
    const ended = { status: "linkEnded" };

    it("reads and answers nothing once that address was taken out, whatever else reaches them", async () => {
      // A wrong number, tried first.
      await addPhone();
      open("email", "text");
      await send();
      await atHome((db) => db.delete(tables.contacts).where(eq(tables.contacts.address, PHONE)));
      wait(31 * MINUTE);
      await work();

      await expect(look(texts.sent[0])).resolves.toStrictEqual({ status: "notFound" });

      await expect(answer(texts.sent[0], "sick")).resolves.toStrictEqual({ status: "notFound" });

      await expect(readAll()).resolves.toMatchObject({ absences: [{ state: "asked" }] });

      // And gives away nothing of where else the school writes to her.
      const link = texts.sent[0] ? linkOf(texts.sent[0]) : "";

      await expect(askFamilyCode(link)).resolves.toStrictEqual({ status: "notFound" });
      await expect(look(mail.sent[0])).resolves.toMatchObject({ status: "ready" });
    });

    it("ends with a stop, which only the same page takes back, right after", async () => {
      await send();
      const link = mail.sent[0] ? linkOf(mail.sent[0]) : "";
      const { deliveryId = "", way = 0 } = readDeliveryLink(link, new Date()) ?? {};
      const stop = (stops: boolean) => changeByLink(link, stopMessages, { deliveryId, stops, way });

      await stop(true);

      await expect(look(mail.sent[0])).resolves.toStrictEqual(ended);

      await stop(false);

      await expect(look(mail.sent[0])).resolves.toMatchObject({ status: "ready" });

      await stop(true);
      wait(11 * MINUTE);

      await expect(stop(false)).resolves.toStrictEqual(ended);
    });

    it("leaves a stop the school made alone, also one made over their own", async () => {
      await send();
      const link = mail.sent[0] ? linkOf(mail.sent[0]) : "";
      const { deliveryId = "", way = 0 } = readDeliveryLink(link, new Date()) ?? {};
      const stop = (stops: boolean) => changeByLink(link, stopMessages, { deliveryId, stops, way });

      const contact = await atHome((db) =>
        db.query.contacts.findFirst({ where: { personId: motherId } }).then(foundRow),
      );

      const setBySchool = (isStopped: boolean) =>
        world.as("office", () =>
          changeSchool(stopContact, {
            contactId: contact?.id ?? "",
            isStopped,
            personId: motherId,
          }),
        );

      await expect(setBySchool(true)).resolves.toMatchObject({ status: "ready" });
      await expect(stop(false)).resolves.toStrictEqual(ended);

      await setBySchool(false);
      await stop(true);
      wait(MINUTE);
      await setBySchool(true);

      await expect(stop(false)).resolves.toStrictEqual(ended);

      // Nor from her own page, past any link, by saying "stop" over it first.
      const onHerPage = (stops: boolean) =>
        world.as("mother", () => changeSchool(stopMessages, { deliveryId, stops }));

      await onHerPage(true);

      await expect(onHerPage(false)).resolves.toStrictEqual({
        reason: "notYourStop",
        status: "refused",
      });
    });

    it("stops messages from a mail app's own button, whose address opens nothing", async () => {
      await send();
      const { stop } = mail.sent[0] ?? {};
      const token = new URL(stop?.oneClickUrl ?? "").searchParams.get("link") ?? "";

      expect(readDeliveryLink(token, new Date())).toBeNull();

      await expect(askByLink(token, seeMessage, { deliveryId: "" })).resolves.toStrictEqual({
        status: "notFound",
      });

      await expect(stopByLink(token)).resolves.toBe(true);
      // A message's own link is no proof here.
      await expect(stopByLink(mail.sent[0] ? linkOf(mail.sent[0]) : "")).resolves.toBe(false);
      await expect(look(mail.sent[0])).resolves.toStrictEqual(ended);
    });

    it("can be read and not answered once the child left", async () => {
      await send();
      const where = { personId: world.home.personId } satisfies Filter<"enrollments">;

      await atHome((db) =>
        db
          .update(tables.enrollments)
          .set({ endsOn: new Date("2026-09-07") })
          .where(matching.enrollments(where)),
      );

      await expect(look(mail.sent[0])).resolves.toMatchObject({ data: { mayAnswer: false } });

      await expect(answer(mail.sent[0], "sick")).resolves.toStrictEqual({
        reason: "hasLeft",
        status: "refused",
      });

      await atHome((db) =>
        db.update(tables.enrollments).set({ endsOn: null }).where(matching.enrollments(where)),
      );

      await expect(look(mail.sent[0])).resolves.toMatchObject({ data: { mayAnswer: true } });
    });
  });

  it("sends nothing and shows nothing once custody ended, however late", async () => {
    await sayAway("unexcused");
    wait(2 * MINUTE);
    open();
    await work();

    const end = () =>
      atHome((db) =>
        db
          .update(tables.guardians)
          .set({ getsMessages: false, maySee: false })
          .where(eq(tables.guardians.adultId, motherId)),
      );

    // The message was written and waiting an hour ago. Then the office changed one line.
    await atHome((db) => db.update(tables.messageDeliveries).set({ state: "waiting", tries: [] }));
    await oweFirstCopy();
    await end();
    open("email");
    wait(60 * MINUTE);
    await work();

    expect(mail.sent).toStrictEqual([]);

    await expect(readAll()).resolves.toMatchObject({
      deliveries: [{ state: "stopped" }],
      dues: [],
    });
  });

  it("shows nothing on a link that worked before custody ended, and takes no answer", async () => {
    await sayAway("unexcused");
    wait(2 * MINUTE);
    await work();

    await expect(look(mail.sent[0])).resolves.toMatchObject({ status: "ready" });

    await atHome((db) => db.delete(tables.guardians).where(eq(tables.guardians.adultId, motherId)));

    await expect(look(mail.sent[0])).resolves.toStrictEqual({ status: "notFound" });
    await expect(answer(mail.sent[0], "unknown")).resolves.toStrictEqual({ status: "notFound" });

    await atHome((db) =>
      db
        .insert(tables.guardians)
        .values({
          adultId: motherId,
          childId: world.home.personId,
          getsMessages: true,
          maySee: true,
          relation: "mother",
        })
        .returning()
        .then(foundRow),
    );
  });

  it("stops working after 30 days, and never opens with a letter changed", async () => {
    await sayAway("unexcused");
    wait(2 * MINUTE);
    await work();
    const link = mail.sent[0] ? linkOf(mail.sent[0]) : "";
    const { deliveryId = "" } = readDeliveryLink(link, new Date()) ?? {};

    const forged = `${link.slice(0, 20)}${link[20] === "A" ? "B" : "A"}${link.slice(21)}`;

    await expect(askByLink(forged, seeMessage, { deliveryId })).resolves.toStrictEqual({
      status: "notFound",
    });

    wait(31 * 24 * 60 * MINUTE);

    await expect(look(mail.sent[0])).resolves.toStrictEqual({ status: "linkEnded" });
  });
});
