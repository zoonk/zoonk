import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { type SchoolWorld, makeSchoolWorld } from "../_test-utils/school-world";
import { type SchoolsDb } from "../access/in-schools";
import { askByLink, changeByLink } from "../access/run-by-link";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { workInSchool } from "../access/work-in-school";
import { seeRoll } from "../attendance/see-roll";
import { takeAttendance } from "../attendance/take-attendance";
import { askFamilyCode } from "../families/family-code";
import { type Sent, makeFakeChannel } from "../messages/_test-utils/fake-channel";
import { runSchoolWork } from "../messages/_test-utils/run-school-work";
import { answerMessage } from "../messages/answer-message";
import { readTries } from "../messages/delivery-tries";
import { openMessage, stopMessages } from "../messages/open-message";
import { type SendingChannel } from "../messages/plan-delivery";
import { seeMessage } from "../messages/see-message";
import { stopByLink } from "../messages/stop-by-link";
import { stopContact } from "../people/family";
import { readDeliveryLink } from "../sessions/delivery-link";
import { readStory } from "./absence-story";
import { sayWhereTheyAre, seeAbsences } from "./list-absences";

const channels = vi.hoisted(() => ({ open: new Map() }));

vi.mock("../messages/channels/open-channels", () => ({ openChannels: () => channels.open }));

const TODAY = "2026-09-08";
const DONE = new Date("2026-09-08T13:45:00Z");
const SECOND = 1000;
const MINUTE = 60 * SECOND;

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

  /** The teacher's "Done", with Ava away or not. */
  async function sayAway(code: string | null) {
    const { classId, enrollmentId } = world.home;

    const roll = await world.as("homeroom", () => askSchool(seeRoll, { classId, day: TODAY }));

    if (roll.status !== "ready") {
      throw new Error("No roll");
    }

    const { revision, students } = roll.data;

    const taken = await world.as("homeroom", () =>
      changeSchool(takeAttendance, {
        by: world.staffId("homeroom"),
        classId,
        classSubjectId: null,
        day: TODAY,
        marks: code ? [{ code, enrollmentId }] : [],
        seen: {
          marks: students.flatMap((student) =>
            student.code && revision > 0
              ? [{ code: student.code, enrollmentId: student.enrollmentId }]
              : [],
          ),
          revision,
        },
        slot: 1,
      }),
    );

    expect(taken.status).toBe("ready");
  }

  /** Away and unexplained, with the question on its way to the family. */
  const send = async () => {
    await sayAway("unexcused");
    wait(2 * MINUTE);
    await work();
  };

  const readAll = async () => {
    const found = await atHome(async (db) => ({
      absences: await db.absence.findMany(),
      deliveries: await db.messageDelivery.findMany({
        include: { message: true },
        where: { message: { absenceId: { not: null } } },
      }),
      dues: await db.schoolDue.findMany(),
      marks: await db.attendanceMark.findMany({ include: { roll: true } }),
    }));

    if (!found) {
      throw new Error("No school");
    }

    return found;
  };

  beforeAll(async () => {
    vi.useFakeTimers({ now: DONE, toFake: ["Date"] });
    world = await makeSchoolWorld();

    const guardian = await atHome((db) =>
      db.guardian.findFirstOrThrow({ where: { childId: world.home.personId, maySee: true } }),
    );

    motherId = guardian?.adultId ?? "";
    open("email");
  }, 60_000);

  afterEach(async () => {
    await atHome(async (db) => {
      await db.schoolMessage.deleteMany({
        where: { OR: [{ absenceId: { not: null } }, { threadId: { not: null } }] },
      });

      await db.absence.deleteMany();
      await db.schoolDue.deleteMany();
      await db.attendanceRoll.deleteMany();
      await db.contact.deleteMany({ where: { channel: "text" } });
      await db.contact.updateMany({ data: { returnedAt: null, stoppedAt: null } });

      await db.guardian.updateMany({
        data: { getsMessages: true, maySee: true },
        where: { adultId: motherId },
      });
    });

    vi.setSystemTime(DONE);
    open("email");
  });

  afterAll(() => {
    vi.useRealTimers();
  });

  const addPhone = () =>
    atHome((db) =>
      db.contact.create({ data: { address: PHONE, channel: "text", personId: motherId } }),
    );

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

    await expect(look(mail.sent[0])).resolves.toMatchObject({ data: { state: "closed" } });
  });

  describe("with the worker killed", () => {
    it("before it wrote the message, writes one when it's back", async () => {
      await sayAway("unexcused");
      wait(2 * MINUTE);

      // Taken by a worker that died at once: nobody finished it, so it's due again after ten minutes.
      await atHome((db) =>
        db.schoolDue.updateMany({ data: { dueAt: new Date(Date.now() + 10 * MINUTE), tries: 1 } }),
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
          expect.objectContaining({ told: { words: "A fever since last night" } }),
        ]),
      },
    });
  });

  it("raises an alarm when the family didn't know: the office, then everyone, until someone writes where", async () => {
    await sayAway("unexcused");
    wait(2 * MINUTE);
    await work();

    await expect(answer(mail.sent[0], "unknown")).resolves.toStrictEqual({
      data: { next: "calling" },
      status: "ready",
    });

    await expect(look(mail.sent[0])).resolves.toMatchObject({
      data: { calledBy: "Olga Rossi", state: "alarm" },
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
    const where = { personId: world.staffId("office") };
    const logins = await atHome((db) => db.schoolLogin.findMany({ where }));
    await atHome((db) => db.schoolLogin.deleteMany({ where }));

    await sayAway("unexcused");
    wait(2 * MINUTE);
    await work();
    await answer(mail.sent[0], "unknown");
    const { alarmed } = await work();

    await atHome((db) =>
      db.schoolLogin.createMany({
        data: (logins ?? []).map(({ personId, userId }) => ({ personId, userId })),
      }),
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
      db.schoolPerson.create({
        data: {
          children: {
            create: {
              childId: world.home.personId,
              getsMessages: true,
              maySee: true,
              relation: "grandmother",
            },
          },
          contacts: {
            create: [
              { address: PHONE, channel: "text" },
              { address: other, channel: "email" },
            ],
          },
          givenName: "Nora",
          searchName: "nora",
        },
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
      data: { next: "calling" },
    });

    await expect(work()).resolves.toMatchObject({ alarmed: [world.staffId("office")] });

    await atHome((db) => db.schoolPerson.delete({ where: { id: adult?.id ?? "" } }));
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

    const see = () =>
      world.as("office", async () => {
        const seen = await askSchool(seeAbsences, { schoolId: world.home.schoolId });
        return seen.status === "ready" ? seen.data.absences : [];
      });

    await expect(see()).resolves.toMatchObject([
      { heard: [{ words: "I don't know where she is" }], state: "toRead" },
    ]);

    // Still there the day after, and gone once a person closes it.
    wait(24 * 60 * MINUTE);
    const [left] = await see();

    expect(left).toMatchObject({ state: "toRead" });

    const { absenceId = "", personId = "" } = left ?? {};

    await world.as("office", () =>
      changeSchool(sayWhereTheyAre, { absenceId, personId, words: "With her aunt" }),
    );

    await expect(see()).resolves.toStrictEqual([]);
  });

  describe("on a link that went to an address of theirs", () => {
    const ended = { status: "linkEnded" };

    it("reads and answers nothing once that address was taken out, whatever else reaches them", async () => {
      // A wrong number, tried first.
      await addPhone();
      open("email", "text");
      await send();
      await atHome((db) => db.contact.deleteMany({ where: { address: PHONE } }));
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
        db.contact.findFirstOrThrow({ where: { personId: motherId } }),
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
      const where = { personId: world.home.personId };

      await atHome((db) =>
        db.enrollment.updateMany({ data: { endsOn: new Date("2026-09-07") }, where }),
      );

      await expect(look(mail.sent[0])).resolves.toMatchObject({ data: { mayAnswer: false } });

      await expect(answer(mail.sent[0], "sick")).resolves.toStrictEqual({
        reason: "hasLeft",
        status: "refused",
      });

      await atHome((db) => db.enrollment.updateMany({ data: { endsOn: null }, where }));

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
        db.guardian.updateMany({
          data: { getsMessages: false, maySee: false },
          where: { adultId: motherId },
        }),
      );

    // The message was written and waiting an hour ago. Then the office changed one line.
    await atHome((db) => db.messageDelivery.updateMany({ data: { state: "waiting", tries: [] } }));
    const { deliveries } = await readAll();

    await atHome((db) =>
      db.schoolDue.createMany({
        data: [{ dueAt: new Date(), kind: "sendUrgent", rowId: deliveries[0]?.id ?? "" }],
      }),
    );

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

    await atHome((db) => db.guardian.deleteMany({ where: { adultId: motherId } }));

    await expect(look(mail.sent[0])).resolves.toStrictEqual({ status: "notFound" });
    await expect(answer(mail.sent[0], "unknown")).resolves.toStrictEqual({ status: "notFound" });

    await atHome((db) =>
      db.guardian.create({
        data: {
          adultId: motherId,
          childId: world.home.personId,
          getsMessages: true,
          maySee: true,
          relation: "mother",
        },
      }),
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
