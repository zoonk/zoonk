import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { type SchoolWorld, makeSchoolWorld } from "../_test-utils/school-world";
import { type SchoolsDb } from "../access/in-schools";
import { askByLink, changeByLink } from "../access/run-by-link";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { workInSchool } from "../access/work-in-school";
import { seeRoll } from "../attendance/see-roll";
import { takeAttendance } from "../attendance/take-attendance";
import { type Sent, makeFakeChannel } from "../messages/_test-utils/fake-channel";
import { runSchoolWork } from "../messages/_test-utils/run-school-work";
import { answerMessage } from "../messages/answer-message";
import { readTries } from "../messages/delivery-tries";
import { openMessage } from "../messages/open-message";
import { type SendingChannel } from "../messages/plan-delivery";
import { seeMessage } from "../messages/see-message";
import { readDeliveryLink } from "../sessions/delivery-link";
import { readStory } from "./absence-story";

const channels = vi.hoisted(() => ({ open: new Map() }));

vi.mock("../messages/channels/open-channels", () => ({ openChannels: () => channels.open }));

const TODAY = "2026-09-08";
const DONE = new Date("2026-09-08T13:45:00Z");
const SECOND = 1000;
const MINUTE = 60 * SECOND;

const linkOf = ({ url }: Sent) => url.slice(url.indexOf("#") + 1);

describe("an absence nobody explained", () => {
  let world: SchoolWorld;
  let motherId: string;
  let mail: ReturnType<typeof makeFakeChannel>;
  let texts: ReturnType<typeof makeFakeChannel>;

  const PHONE = "+15125550142";
  const atHome = <T>(run: (db: SchoolsDb) => Promise<T>) =>
    workInSchool(world.home.schoolId, ({ db }) => run(db));

  const wait = (ms: number) => vi.setSystemTime(Date.now() + ms);
  const work = () => runSchoolWork(world.home.schoolId);
  const mailbox = () => world.accounts.mother.email;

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

    const answer = await world.as("homeroom", () =>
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

    expect(answer.status).toBe("ready");
  }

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

  beforeAll(async () => {
    vi.useFakeTimers({ now: DONE, toFake: ["Date"] });
    world = await makeSchoolWorld();

    const guardian = await atHome((db) =>
      db.guardian.findFirstOrThrow({ where: { childId: world.home.personId, maySee: true } }),
    );

    motherId = guardian?.adultId ?? "";
    open("email");
  });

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
      data: { then: "known" },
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
      data: { then: "calling" },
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
        data: [{ dueAt: new Date(), kind: "sendDelivery", rowId: deliveries[0]?.id ?? "" }],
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
