import { randomInt } from "node:crypto";
import { foundRow, matching, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { parseIsoDay, toIsoDay } from "@zoonk/utils/calendar-day";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { addPerson } from "../_test-utils/add-person";
import { makeOneSchool } from "../_test-utils/one-school";
import { type Account, signInToSchool } from "../_test-utils/sign-in";
import { readStory } from "../absences/absence-story";
import { startCase } from "../absences/hold-absence";
import { TELL_WORK } from "../absences/settle-absence";
import { changeByLink } from "../access/run-by-link";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { unseal } from "../access/seal";
import { oweSchoolWork } from "../due/school-due";
import { type FakeChannel, makeFakeChannel } from "../messages/_test-utils/fake-channel";
import { runSchoolWork } from "../messages/_test-utils/run-school-work";
import { answerMessage } from "../messages/answer-message";
import { receiveEvents } from "../messages/receive-events";
import { sendMessage } from "../messages/send-message";
import { readDeliveryLink } from "../sessions/delivery-link";
import { listChildren } from "./list-children";
import { listQuestions } from "./list-questions";

const channels = vi.hoisted(() => ({ open: new Map() }));

vi.mock("../messages/channels/open-channels", () => ({ openChannels: () => channels.open }));

const DAY = 86_400_000;

type Name = readonly [string, string];

const ANA = ["Ana", "Reis"] as const;
const LEO = ["Leo", "Reis"] as const;
const LIV = ["Liv", "Reis"] as const;
const ROSA = ["Rosa", "Reis"] as const;

const REPLY = {
  channel: "text",
  choice: null,
  kind: "reply",
  quotes: null,
  stops: false,
  voice: null,
} as const;

const pass = (days: number) => vi.setSystemTime(Date.now() + days * DAY);

type School = Awaited<ReturnType<typeof makeOneSchool>>;

const readQuestions = async () => {
  const seen = await askSchool(listQuestions, {});
  return seen.status === "ready" ? seen.data : [];
};

describe("a mother with a child in each of two schools", { timeout: 60_000 }, () => {
  let mother: Account;
  let mail: FakeChannel;
  let river: School;
  let hill: School;

  const makeWith = (name: string, students: readonly Name[]) =>
    makeOneSchool({
      classes: [{ grade: "6", name: "6A", students: [...students], subjects: ["math"] }],
      families: [
        {
          children: students.map((child) => ({ maySee: true, name: child })),
          email: mother.email,
          name: ROSA,
          relation: "mother",
        },
      ],
      name,
    });

  const markAway = (school: School, child: Name, day = parseIsoDay(toIsoDay(new Date()))) =>
    school.within(async (db) => {
      const { id } = foundRow(
        await db
          .insert(tables.absences)
          .values({
            day,
            personId: school.personId(child),
            ...startCase([{ at: new Date(), personId: null, step: "away" }]),
          })
          .returning(),
      );

      await oweSchoolWork(db, { dueAt: new Date(), kind: TELL_WORK, rowId: id });
    });

  const ask = async (school: School, child: Name, day?: Date) => {
    await markAway(school, child, day);
    await runSchoolWork(school.schoolId);
  };

  const listAbsences = async () => {
    const kept = await Promise.all(
      [river, hill].map((school) =>
        school.within((db) => db.query.absences.findMany({ with: { person: true } })),
      ),
    );

    return kept.flat();
  };

  /** What the family wrote, by whose absence it's kept under. */
  const listWords = async () => {
    const absences = await listAbsences();

    return absences.flatMap(({ person, story }) =>
      readStory(story).flatMap((step) =>
        step.step === "answered" && step.words
          ? [`${person.givenName}: ${unseal(step.words)}`]
          : [],
      ),
    );
  };

  /** What reached whoever wrote to them. */
  const listReplies = async () => {
    const kept = await Promise.all(
      [river, hill].map((school) =>
        school.within((db) =>
          db.query.schoolMessages.findMany({
            orderBy: { createdAt: "asc" },
            where: { fromFamily: true },
          }),
        ),
      ),
    );

    return kept.flat().map(({ words }) => words);
  };

  beforeEach(async () => {
    vi.useFakeTimers({ now: new Date("2026-09-08T15:00:00Z"), toFake: ["Date"] });
    mail = makeFakeChannel("email");
    channels.open = new Map([["email", mail.channel]]);
    mother = await userFixture({ name: "Rosa Reis" });
    river = await makeWith("River School", [ANA, LIV]);
    hill = await makeWith("Hill School", [LEO]);
  }, 60_000);

  afterEach(() => {
    vi.useRealTimers();
  });

  it("hears from each about its own, answers each, and neither school learns of the other", async () => {
    await markAway(river, ANA);
    await markAway(hill, LEO);
    await runSchoolWork(river.schoolId);
    await runSchoolWork(hill.schoolId);

    expect(mail.sent.map(({ school, title }) => ({ school, title }))).toStrictEqual([
      { school: "River School", title: expect.stringContaining("Ana") },
      { school: "Hill School", title: expect.stringContaining("Leo") },
    ]);

    await signInToSchool(mother);

    const children = await askSchool(listChildren, {});
    const names = children.status === "ready" ? children.data.map(({ name }) => name) : [];

    expect(names.toSorted()).toStrictEqual(["Ana", "Leo", "Liv"]);

    const questions = await readQuestions();
    const ofRiver = questions.find(({ schoolId }) => schoolId === river.schoolId);

    expect(questions).toHaveLength(2);

    await expect(
      changeSchool(answerMessage, {
        choice: "sick",
        deliveryId: ofRiver?.deliveryId ?? "",
        words: null,
      }),
    ).resolves.toMatchObject({ status: "ready" });

    await expect(readQuestions()).resolves.toMatchObject([{ schoolId: hill.schoolId }]);

    const states = await Promise.all(
      [river, hill].map((school) =>
        school.within((db) =>
          db.query.absences.findFirst({ columns: { state: true } }).then(foundRow),
        ),
      ),
    );

    expect(states).toStrictEqual([{ state: "explained" }, { state: "asked" }]);
  });

  describe("by one phone", () => {
    let phone: string;
    let texts: FakeChannel;

    const addPhone = (school: School, person: Name) =>
      school.within((db) =>
        db
          .insert(tables.contacts)
          .values({ address: phone, channel: "text", personId: school.personId(person) })
          .returning()
          .then(foundRow),
      );

    const say = (id: string, words: string, quotes: string | null = null) =>
      receiveEvents([{ ...REPLY, from: phone, id, quotes, words }]);

    beforeEach(async () => {
      phone = `+1512${String(randomInt(10_000_000)).padStart(7, "0")}`;
      texts = makeFakeChannel("text");
      channels.open = new Map([["text", texts.channel]]);
      await addPhone(river, ROSA);
      await addPhone(hill, ROSA);
    });

    it("has a plain reply kept as the answer to the only message that phone got, once if it's told twice", async () => {
      await ask(river, ANA);
      await say("SM1", "Ana is with her aunt");

      // The provider tells us again, once the other school has asked too.
      await ask(hill, LEO);
      await say("SM1", "Ana is with her aunt");

      await expect(listWords()).resolves.toStrictEqual(["Ana: Ana is with her aunt"]);
      expect(texts.writtenBack).toStrictEqual([]);
    });

    it("reaches both offices at once when both children are missing, and asks which with a link to each", async () => {
      await ask(river, ANA);
      await ask(hill, LEO);
      await say("SM1", "She is with her aunt");
      await say("SM2", "Back tomorrow");
      await say("SM3", "This one", "a-message-nobody-sent");

      const words = ["She is with her aunt", "Back tomorrow", "This one"];

      await expect(listWords()).resolves.toStrictEqual([
        ...words.map((one) => `Ana: ${one}`),
        ...words.map((one) => `Leo: ${one}`),
      ]);

      // Nothing is settled by them, and she's still asked about each.
      await expect(listAbsences()).resolves.toMatchObject([
        { state: "toRead" },
        { state: "toRead" },
      ]);

      await signInToSchool(mother);

      await expect(readQuestions()).resolves.toHaveLength(2);

      expect(texts.writtenBack).toHaveLength(1);

      const [{ address, words: back } = { address: "", words: "" }] = texts.writtenBack;

      const links = [...back.matchAll(/#(?<link>\S+)/gu)].flatMap(
        ({ groups }) => groups?.link ?? [],
      );

      expect(address).toBe(phone);
      expect(back).toMatch(/Hill School: Leo.*River School: Ana/su);
      expect(links).toHaveLength(2);

      const [ofLeo = ""] = links;
      const deliveryId = readDeliveryLink(ofLeo, new Date())?.deliveryId ?? "";
      await changeByLink(ofLeo, answerMessage, { choice: "sick", deliveryId, words: null });

      await expect(listAbsences()).resolves.toMatchObject([
        { reason: null, state: "toRead" },
        { reason: "sick", state: "toRead" },
      ]);
    });

    it("adds what she writes after her tap to the same day's case, and asks nothing", async () => {
      await ask(river, ANA);

      const [sent] = texts.sent;
      const link = sent?.url.split("#")[1] ?? "";
      const deliveryId = readDeliveryLink(link, new Date())?.deliveryId ?? "";
      await changeByLink(link, answerMessage, { choice: "sick", deliveryId, words: null });
      await say("SM1", "She has a fever too");

      await expect(listWords()).resolves.toStrictEqual(["Ana: She has a fever too"]);
      expect(texts.writtenBack).toStrictEqual([]);
    });

    it("answers what's still talked about, through the days of one family", async () => {
      const write = async (words: string, personIds: string[] | null) => {
        await river.signIn();

        const sent = await changeSchool(
          sendMessage,
          personIds
            ? { asks: null, classId: river.classId("6A"), personIds, words }
            : { asks: null, classId: river.classId("6A"), personIds: null, words },
        );

        expect(sent.status).toBe("ready");

        vi.setSystemTime(Date.now() + 60_000);
        await runSchoolWork(river.schoolId);
      };

      await write("The school year starts on Monday.", null);
      await say("SM1", "Thank you");
      pass(13);
      await write("Ana forgot her book.", [river.personId(ANA)]);
      await say("SM2", "She'll have it on Tuesday");

      // Two weeks after the letter and a day after the teacher's, she's missing.
      pass(1);
      await ask(river, ANA, new Date("2026-09-22"));
      await say("SM3", "She's ill");

      await expect(listReplies()).resolves.toStrictEqual([
        "Thank you",
        "She'll have it on Tuesday",
      ]);

      await expect(listWords()).resolves.toStrictEqual(["Ana: She's ill"]);

      expect(texts.writtenBack).toHaveLength(1);
      expect(texts.writtenBack[0]?.words).toMatch(/isn’t at school.*About Ana\n“Ana forgot/su);
      expect(texts.writtenBack[0]?.words).not.toContain("school year");

      // Two weeks later nothing is open, so what she writes is nobody's answer.
      pass(14);
      await say("SM4", "Is there school tomorrow?");

      await expect(listReplies()).resolves.toHaveLength(2);
      expect(texts.writtenBack).toHaveLength(2);
    });

    it("asks which when both schools wrote to every family that day", async () => {
      for (const school of [river, hill]) {
        // oxlint-disable-next-line no-await-in-loop -- One is signed in at a time.
        await school.signIn();

        // oxlint-disable-next-line no-await-in-loop -- As above.
        await changeSchool(sendMessage, {
          asks: null,
          classId: school.classId("6A"),
          personIds: null,
          words: "There's a trip on Friday.",
        });

        vi.setSystemTime(Date.now() + 60_000);
        // oxlint-disable-next-line no-await-in-loop -- As above.
        await runSchoolWork(school.schoolId);
      }

      await say("SM1", "She can't go");

      await expect(listReplies()).resolves.toStrictEqual([]);
      expect(texts.writtenBack).toHaveLength(1);
    });

    it("counts a text whose sending nobody confirmed as one it may be about", async () => {
      await ask(river, ANA);
      texts.next(phone, "diesAfter");
      await ask(hill, LEO);
      await say("SM1", "At home");

      await expect(listWords()).resolves.toStrictEqual(["Ana: At home", "Leo: At home"]);
      expect(texts.writtenBack).toHaveLength(1);
    });

    it("takes two parents' copies of one message for one message", async () => {
      await river.within((db) =>
        addPerson(db, {
          children: [
            { childId: river.personId(ANA), getsMessages: true, maySee: true, relation: "father" },
          ],
          contacts: [{ address: phone, channel: "text" }],
          givenName: "Rui",
          searchName: "rui",
        }),
      );

      await ask(river, ANA);

      expect(texts.sent).toHaveLength(2);

      await say("SM1", "She is ill");

      await expect(listWords()).resolves.toStrictEqual(["Ana: She is ill"]);
      expect(texts.writtenBack).toStrictEqual([]);
    });

    it("stops for every school that wrote to it", async () => {
      await ask(river, ANA);
      await ask(hill, LEO);
      await say("SM1", "Stop");

      const stopped = await Promise.all(
        [river, hill].map((school) =>
          school.within((db) =>
            db.$count(tables.contacts, matching.contacts({ stoppedAt: { isNotNull: true } })),
          ),
        ),
      );

      expect(stopped).toStrictEqual([1, 1]);
    });
  });
});
