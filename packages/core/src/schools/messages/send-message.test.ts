import { type translateSchoolMessage } from "@zoonk/ai/tasks/schools/translate-school-message";
import { eq, foundRow, matching, tables } from "@zoonk/db";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { type SchoolWorld, makeSchoolWorld } from "../_test-utils/school-world";
import { type SchoolsDb } from "../access/in-schools";
import { askByLink, changeByLink } from "../access/run-by-link";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { workInSchool } from "../access/work-in-school";
import { listQuestions } from "../families/list-children";
import { readDeliveryLink } from "../sessions/delivery-link";
import { type FakeChannel, type Sent, makeFakeChannel } from "./_test-utils/fake-channel";
import { runSchoolWork } from "./_test-utils/run-school-work";
import { answerMessage } from "./answer-message";
import { listTalks } from "./list-talks";
import { receiveEvents } from "./receive-events";
import { seeMessage } from "./see-message";
import { seeSentMessage, seeThread } from "./see-thread";
import { sendMessage, takeBackMessage } from "./send-message";
import { TAKE_BACK_MS } from "./write-message";
import { writeToTeacher } from "./write-to-teacher";

const channels = vi.hoisted(() => ({ open: new Map() }));

vi.mock("./channels/open-channels", () => ({ openChannels: () => channels.open }));

const translate = vi.hoisted(() => vi.fn());

vi.mock("@zoonk/ai/tasks/schools/translate-school-message", () => ({
  translateSchoolMessage: translate,
}));

type Asked = Parameters<typeof translateSchoolMessage>[0];

const MINUTE = 60_000;
/** A school day at ten in the morning. */
const MORNING = new Date("2026-09-08T15:00:00Z");

const linkOf = ({ url }: Sent) => url.slice(url.indexOf("#") + 1);
const deliveryOf = (sent: Sent) => readDeliveryLink(linkOf(sent), new Date())?.deliveryId ?? "";

const wait = (ms: number) => vi.setSystemTime(Date.now() + ms);

const toPerson = (id: string, givenName: string) => ({
  familyName: "Lote",
  givenName,
  id,
  searchName: givenName.toLowerCase(),
});

describe("a message to families", { timeout: 60_000 }, () => {
  let world: SchoolWorld;
  let mail: FakeChannel;
  let texts: FakeChannel;

  const work = () => runSchoolWork(world.home.schoolId);

  const atHome = async <T>(run: (db: SchoolsDb) => Promise<T>) => {
    const done = await workInSchool(world.home.schoolId, async ({ db }) => ({
      row: await run(db),
    }));

    if (!done) {
      throw new Error("No school");
    }

    return done.row;
  };

  const write = (
    words: string,
    asks: { kind: "yesNo" } | null = null,
    personIds: string[] | null = [world.home.personId],
  ) =>
    world.as("homeroom", async () => {
      const { classId } = world.home;
      const answer = await changeSchool(sendMessage, { asks, classId, personIds, words });

      if (answer.status !== "ready") {
        throw new Error(JSON.stringify(answer));
      }

      return answer.data;
    });

  beforeAll(async () => {
    vi.useFakeTimers({ now: MORNING, toFake: ["Date"] });
    world = await makeSchoolWorld();
  }, 60_000);

  beforeEach(async () => {
    vi.useFakeTimers({ now: MORNING, toFake: ["Date"] });
    mail = makeFakeChannel("email");
    texts = makeFakeChannel("text");

    channels.open = new Map([
      ["email", mail.channel],
      ["text", texts.channel],
    ]);

    translate
      .mockReset()
      .mockImplementation(async ({ options, to, words }: Asked) => ({
        data: { options: options.map((one) => `[${to}] ${one}`), words: `[${to}] ${words}` },
      }));

    await atHome(async (db) => {
      await db.delete(tables.schoolMessages);
      await db.delete(tables.schoolDues);
      await db.update(tables.contacts).set({ language: null, returnedAt: null, stoppedAt: null });
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("reaches them in their own language with nobody's name in a model, and their words come back in the teacher's", async () => {
    await atHome((db) => db.update(tables.contacts).set({ language: "ar" }));

    await write("Ava needs a jacket on Friday. Write to hana@example.com, says Hana.", {
      kind: "yesNo",
    });

    wait(MINUTE);
    await work();

    const [arrived] = mail.sent;

    if (!arrived) {
      throw new Error("Nothing arrived");
    }

    // Her father may not hear about Ava.
    expect(mail.sent).toHaveLength(1);

    expect(arrived).toMatchObject({
      language: "ar",
      words: "[ar] Ava needs a jacket on Friday. Write to hana@example.com, says Hana.",
    });

    expect(JSON.stringify(translate.mock.calls)).not.toMatch(/Ava|Hana|hana@/u);

    await expect(
      askByLink(linkOf(arrived), seeMessage, { deliveryId: deliveryOf(arrived) }),
    ).resolves.toMatchObject({
      data: {
        original: {
          language: "en",
          words: "Ava needs a jacket on Friday. Write to hana@example.com, says Hana.",
        },
      },
    });

    await changeByLink(linkOf(arrived), answerMessage, {
      choice: "yes",
      deliveryId: deliveryOf(arrived),
      words: "نعم",
    });

    await work();

    const talks = await world.as("homeroom", () => askSchool(listTalks, {}));

    expect(JSON.stringify(talks)).toContain("[en] نعم");

    // Nobody but whoever wrote reads what a family says back, the principal included.
    await expect(
      world.as("principal", () => askSchool(seeThread, { deliveryId: deliveryOf(arrived) })),
    ).resolves.toMatchObject({ status: "notFound" });

    await expect(
      world.as("mathTeacher", () => askSchool(listTalks, {})),
    ).resolves.not.toMatchObject({ data: [expect.anything()] });
  });

  it("goes in the teacher's words when no translation comes, rather than not at all", async () => {
    await atHome((db) => db.update(tables.contacts).set({ language: "tr" }));
    translate.mockRejectedValue(new Error("No model"));
    await write("Bring a hat.");

    for (const _ of [1, 2, 3]) {
      wait(20 * MINUTE);
      // oxlint-disable-next-line no-await-in-loop -- One look after another.
      await work();
    }

    expect(mail.sent).toMatchObject([{ words: "Bring a hat." }]);
  });

  it("is only its sender's while it can be taken back, and stays once somebody read it", async () => {
    // Late in the evening, so nothing leaves until the morning.
    vi.setSystemTime(new Date("2026-09-09T02:00:00Z"));
    const { deliveryId } = await write("Ava forgot her jacket.", { kind: "yesNo" });
    const listAsked = () => world.as("mother", () => askSchool(listQuestions, {}));

    const readIt = () =>
      world.as("mother", () =>
        changeSchool(answerMessage, { choice: "yes", deliveryId, words: null }),
      );

    await expect(listAsked()).resolves.toMatchObject({ data: [] });
    await expect(readIt()).resolves.toMatchObject({ status: "notFound" });

    wait(TAKE_BACK_MS);

    await expect(listAsked()).resolves.toMatchObject({ data: [{ deliveryId }] });
    await expect(readIt()).resolves.toMatchObject({ status: "ready" });

    await expect(
      world.as("homeroom", () => changeSchool(takeBackMessage, { deliveryId })),
    ).resolves.toMatchObject({ reason: "alreadyGone", status: "refused" });
  });

  it("goes another way when a text comes back before we hear that it was taken", async () => {
    const phone = "+15125550188";

    const contact = await atHome(async (db) => {
      const { adultId } = foundRow(
        await db.query.guardians.findFirst({
          where: { childId: world.home.personId, maySee: true },
        }),
      );

      return db
        .insert(tables.contacts)
        .values({ address: phone, channel: "text", personId: adultId })
        .returning()
        .then(foundRow);
    });

    const { send } = texts.channel;

    texts.channel.send = async (message) => {
      const report = { kind: "report", reference: message.reference } as const;
      await receiveEvents([{ ...report, result: "returned" }]);
      const taken = await send(message);
      await receiveEvents([{ ...report, result: "sent" }]);
      return taken;
    };

    await write("The bus leaves at eight.");
    wait(MINUTE);
    await work();

    expect(texts.to(phone)).toHaveLength(1);
    expect(mail.sent).toMatchObject([{ words: "The bus leaves at eight." }]);

    await atHome((db) =>
      db
        .delete(tables.contacts)
        .where(eq(tables.contacts.id, contact.id))
        .returning()
        .then(foundRow),
    );
  });

  it("can be taken back until it leaves, and not a moment after", async () => {
    const first = await write("Wrong class, sorry.");

    await expect(
      world.as("homeroom", () => changeSchool(takeBackMessage, { deliveryId: first.deliveryId })),
    ).resolves.toMatchObject({ status: "ready" });

    wait(MINUTE);
    await work();

    expect(mail.sent).toStrictEqual([]);

    const second = await write("The right one.");
    wait(MINUTE);
    await work();

    await expect(
      world.as("homeroom", () => changeSchool(takeBackMessage, { deliveryId: second.deliveryId })),
    ).resolves.toMatchObject({ reason: "alreadyGone", status: "refused" });

    expect(mail.sent).toHaveLength(1);
  });

  it("stops for good when they say so by text, and says so to the school", async () => {
    const phone = "+15125550177";

    const contactId = await atHome(async (db) => {
      const guardian = foundRow(
        await db.query.guardians.findFirst({
          where: { childId: world.home.personId, maySee: true },
        }),
      );

      const contact = foundRow(
        await db
          .insert(tables.contacts)
          .values({ address: phone, channel: "text", personId: guardian.adultId })
          .returning(),
      );

      return contact.id;
    });

    await write("The bus leaves at eight.");
    wait(MINUTE);
    await work();

    expect(texts.to(phone)).toHaveLength(1);

    const reply = { choice: null, from: phone, kind: "reply", quotes: null, voice: null } as const;

    await receiveEvents([{ ...reply, channel: "text", id: "SM1", stops: false, words: "STOP." }]);

    await expect(
      atHome((db) => db.query.contacts.findFirst({ where: { id: contactId } })),
    ).resolves.toMatchObject({ stoppedAt: expect.any(Date) });

    await write("Another one.");
    wait(MINUTE);
    await work();

    expect(texts.to(phone)).toHaveLength(1);
    expect(mail.sent).toHaveLength(1);

    await atHome((db) =>
      db
        .delete(tables.contacts)
        .where(eq(tables.contacts.id, contactId))
        .returning()
        .then(foundRow),
    );
  });

  it("tells a school of 400 families what became of each: 60 with nowhere to write, 12 that bounced, 5 languages", async () => {
    const LANGUAGES = ["en", "es", "ar", "vi", "zh"];
    const { classId, enrollmentId } = world.home;

    const { gradeKey, startsOn } = await atHome((db) =>
      db.query.enrollments.findFirst({ where: { id: enrollmentId } }).then(foundRow),
    );

    const families = Array.from({ length: 400 }, (_, index) => ({
      address: `family${index}@example.com`,
      adultId: crypto.randomUUID(),
      childId: crypto.randomUUID(),
      hasContact: index >= 60,
      index,
    }));

    await atHome(async (db) => {
      await db
        .insert(tables.schoolPeople)
        .values(
          families.flatMap(({ adultId, childId, index }) => [
            toPerson(childId, `Child${index}`),
            toPerson(adultId, `Adult${index}`),
          ]),
        );

      await db
        .insert(tables.enrollments)
        .values(
          families.map(({ childId }) => ({ classId, gradeKey, personId: childId, startsOn })),
        );

      await db
        .insert(tables.guardians)
        .values(
          families.map(({ adultId, childId }) => ({
            adultId,
            childId,
            getsMessages: true,
            maySee: true,
            relation: "mother",
          })),
        );

      await db
        .insert(tables.contacts)
        .values(
          families.flatMap(({ address, adultId, hasContact, index }) =>
            hasContact
              ? [
                  {
                    address,
                    channel: "email" as const,
                    language: LANGUAGES[index % LANGUAGES.length],
                    personId: adultId,
                  },
                ]
              : [],
          ),
        );
    });

    await world.as("mother", () =>
      changeSchool(writeToTeacher, {
        personId: world.home.personId,
        teacherId: world.staffId("homeroom"),
        words: "I need help.",
      }),
    );

    families.slice(60, 72).forEach(({ address }) => mail.next(address, { result: "gone" }));

    const { deliveryId } = await write(
      "No school on Friday.",
      { kind: "yesNo" },
      families.map(({ childId }) => childId),
    );

    // However many it went to, it's one row, and hides nobody who's waiting.
    await expect(world.as("homeroom", () => askSchool(listTalks, {}))).resolves.toMatchObject({
      data: [
        { audience: { count: 400 }, words: "No school on Friday." },
        { isNew: true, words: "I need help." },
      ],
    });

    // A step that died is tried again in ten minutes, so here it would look like nobody was told.
    wait(MINUTE);

    await expect(work()).resolves.toMatchObject({ died: [] });

    wait(MINUTE);

    await expect(work()).resolves.toMatchObject({ died: [] });

    expect(mail.sent).toHaveLength(328);
    expect(new Set(mail.sent.map(({ address }) => address)).size).toBe(328);
    // One call for each language that isn't the teacher's, however many families read it.
    expect(translate).toHaveBeenCalledTimes(4);

    const seen = await world.as("homeroom", () => askSchool(seeSentMessage, { deliveryId }));

    if (seen.status !== "ready") {
      throw new Error(seen.status);
    }

    const states = Map.groupBy(seen.data.families, ({ state }) => state);

    expect(seen.data.families).toHaveLength(400);
    expect(states.get("sent")).toHaveLength(328);
    // 60 the school has nowhere to write, and 12 whose address nobody has.
    expect(states.get("unreached")).toHaveLength(72);
    expect(seen.data.languages.toSorted()).toStrictEqual(LANGUAGES.toSorted());

    await atHome((db) =>
      db
        .delete(tables.schoolPeople)
        .where(
          matching.schoolPeople({
            id: { in: families.flatMap(({ adultId, childId }) => [adultId, childId]) },
          }),
        ),
    );
  });
});
