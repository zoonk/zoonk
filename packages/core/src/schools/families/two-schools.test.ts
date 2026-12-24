import { randomInt } from "node:crypto";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeOneSchool } from "../_test-utils/one-school";
import { type Account, signInToSchool } from "../_test-utils/sign-in";
import { readStory } from "../absences/absence-story";
import { startCase } from "../absences/hold-absence";
import { TELL_WORK } from "../absences/settle-absence";
import { changeByLink } from "../access/run-by-link";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { unseal } from "../access/seal";
import { toDate, toDay } from "../day/day-date";
import { oweSchoolWork } from "../due/school-due";
import { type FakeChannel, makeFakeChannel } from "../messages/_test-utils/fake-channel";
import { runSchoolWork } from "../messages/_test-utils/run-school-work";
import { answerMessage } from "../messages/answer-message";
import { receiveEvents } from "../messages/receive-events";
import { readDeliveryLink } from "../sessions/delivery-link";
import { listChildren, listQuestions } from "./list-children";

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

  const markAway = (school: School, child: Name) =>
    school.within(async (db) => {
      const { id } = await db.absence.create({
        data: {
          day: toDate(toDay(new Date())),
          personId: school.personId(child),
          ...startCase([{ at: new Date(), personId: null, step: "away" }]),
        },
      });

      await oweSchoolWork(db, { dueAt: new Date(), kind: TELL_WORK, rowId: id });
    });

  const ask = async (school: School, child: Name) => {
    await markAway(school, child);
    await runSchoolWork(school.schoolId);
  };

  /** What the family wrote, by whose absence it's kept under. */
  const listWords = async () => {
    const kept = await Promise.all(
      [river, hill].map((school) =>
        school.within((db) => db.absence.findMany({ include: { person: true } })),
      ),
    );

    return kept
      .flat()
      .flatMap(({ person, story }) =>
        readStory(story).flatMap((step) =>
          step.step === "answered" && step.words
            ? [`${person.givenName}: ${unseal(step.words)}`]
            : [],
        ),
      );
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
        school.within((db) => db.absence.findFirstOrThrow({ select: { state: true } })),
      ),
    );

    expect(states).toStrictEqual([{ state: "explained" }, { state: "asked" }]);
  });

  describe("by one phone", () => {
    let phone: string;
    let texts: FakeChannel;

    const addPhone = (school: School, person: Name) =>
      school.within((db) =>
        db.contact.create({
          data: { address: phone, channel: "text", personId: school.personId(person) },
        }),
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

    it("never has a reply guessed among three children: it's asked once, with a link to each", async () => {
      await ask(river, ANA);
      vi.setSystemTime(Date.now() + DAY);
      await ask(hill, LEO);
      await ask(river, LIV);

      // Written about Ana yesterday, and with us only now.
      await say("SM1", "Ana is with her aunt");
      await say("SM2", "She'll be back tomorrow");
      await say("SM3", "This one", "a-message-nobody-sent");

      await expect(listWords()).resolves.toStrictEqual([]);
      expect(texts.writtenBack).toHaveLength(1);

      const [{ address, words } = { address: "", words: "" }] = texts.writtenBack;
      const links = [...words.matchAll(/#(?<link>\S+)/gu)].map(({ groups }) => groups?.link);

      expect(address).toBe(phone);
      expect(words).toMatch(/Liv.*Hill School: Leo.*River School: Tuesday: Ana/su);
      expect(links).toHaveLength(3);

      const deliveryId = readDeliveryLink(links[2] ?? "", new Date())?.deliveryId ?? "";

      await changeByLink(links[2] ?? "", answerMessage, {
        choice: null,
        deliveryId,
        words: "Ana is with her aunt",
      });

      await expect(listWords()).resolves.toStrictEqual(["Ana: Ana is with her aunt"]);
    });

    it("counts a text whose sending nobody confirmed as one it may be about", async () => {
      await ask(river, ANA);
      texts.next(phone, "diesAfter");
      await ask(hill, LEO);
      await say("SM1", "He is ill");

      await expect(listWords()).resolves.toStrictEqual([]);
      expect(texts.writtenBack).toHaveLength(1);
    });

    it("takes two parents' copies of one message for one message", async () => {
      await river.within((db) =>
        db.schoolPerson.create({
          data: {
            children: {
              create: {
                childId: river.personId(ANA),
                getsMessages: true,
                maySee: true,
                relation: "father",
              },
            },
            contacts: { create: { address: phone, channel: "text" } },
            givenName: "Rui",
            searchName: "rui",
          },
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
          school.within((db) => db.contact.count({ where: { stoppedAt: { not: null } } })),
        ),
      );

      expect(stopped).toStrictEqual([1, 1]);
    });
  });
});
