import { eq, foundRow, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeOneSchool } from "../_test-utils/one-school";
import { type Account, asAccount } from "../_test-utils/sign-in";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { sayAiChoice } from "../ai/family-no";
import { seeAnswerFile } from "./answer-files";
import { answerMessage } from "./answer-message";
import { listTalks } from "./list-talks";
import { signAnswerFile } from "./message-files";
import { listLanguagesToWrite } from "./prepare-message";
import { seeThread } from "./see-thread";
import { sendMessage, writeInTalk } from "./send-message";
import { TAKE_BACK_MS } from "./write-message";
import { writeToTeacher } from "./write-to-teacher";

vi.mock("./channels/open-channels", () => ({ openChannels: () => new Map() }));

const ANA = ["Ana", "Reis"] as const;
const LEO = ["Leo", "Reis"] as const;
const EVE = ["Eve", "Holt"] as const;
const ROSA = ["Rosa", "Reis"] as const;
const OLAF = ["Olaf", "Holt"] as const;

const toDay = (days: number) => new Date(Date.now() + days * 86_400_000);

describe("a talk that a message to a whole class opened", { timeout: 60_000 }, () => {
  let school: Awaited<ReturnType<typeof makeOneSchool>>;
  let people: { ida: Account; olaf: Account; rosa: Account };

  const as = <T>(person: keyof typeof people, act: () => Promise<T>): Promise<T> =>
    asAccount(people[person], act);

  const ask = async (kind: "file" | "yesNo" = "yesNo") => {
    await as("ida", () =>
      changeSchool(sendMessage, {
        asks: { kind },
        classId: school.classId("6A"),
        personIds: null,
        words: "Can your child come on the trip?",
      }),
    );

    vi.setSystemTime(Date.now() + TAKE_BACK_MS);
  };

  const listCopies = (adult: readonly [string, string]) =>
    school.within((db) =>
      db.query.messageDeliveries.findMany({
        orderBy: { createdAt: "asc" },
        where: {
          OR: [
            { personId: school.personId(adult) },
            { message: { senderId: school.personId(adult) } },
          ],
        },
      }),
    );

  const reply = async (person: "olaf" | "rosa", choice: "no" | "yes", words: string) => {
    const [copy] = await listCopies(person === "olaf" ? OLAF : ROSA);

    return as(person, () =>
      changeSchool(answerMessage, { choice, deliveryId: copy?.id ?? "", words }),
    );
  };

  const see = async (person: keyof typeof people, deliveryId: string) => {
    const seen = await as(person, () => askSchool(seeThread, { deliveryId }));

    if (seen.status !== "ready") {
      throw new Error(seen.status);
    }

    return seen.data;
  };

  /** They were in the class, and aren't anymore. */
  const leave = (personId: string) =>
    school.within((db) =>
      db
        .update(tables.enrollments)
        .set({ endsOn: new Date("2026-08-01"), startsOn: new Date("2026-07-01") })
        .where(eq(tables.enrollments.personId, personId)),
    );

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ["Date"] });

    const [ida, rosa, olaf] = await Promise.all(
      ["Ida", "Rosa", "Olaf"].map((name) => userFixture({ name })),
    );

    people = { ida, olaf, rosa } as typeof people;

    school = await makeOneSchool({
      classes: [{ grade: "6", name: "6A", students: [ANA, EVE, LEO], subjects: ["math"] }],
      families: [
        {
          children: [ANA, LEO].map((name) => ({ maySee: true, name })),
          email: people.rosa.email,
          name: ROSA,
          relation: "mother",
        },
        {
          children: [{ maySee: true, name: EVE }],
          email: people.olaf.email,
          name: OLAF,
          relation: "father",
        },
      ],
      staff: [
        {
          email: people.ida.email,
          name: ["Ida", "Vance"],
          place: { inClass: "6A" },
          role: "teacher",
        },
      ],
    });
  }, 60_000);

  afterEach(() => {
    vi.useRealTimers();
  });

  it("shows a family its own answer alone, whichever of its messages it opens", async () => {
    await ask();
    await reply("olaf", "no", "We can't pay for it. Please don't tell Eve.");
    await reply("rosa", "yes", "Ana will come.");

    const copies = await listCopies(OLAF);

    expect(copies.length).toBeGreaterThan(1);

    const talks = await Promise.all(copies.map(({ id }) => see("olaf", id)));

    for (const talk of talks) {
      expect(JSON.stringify(talk)).not.toContain("Ana");
      expect(talk.messages).toMatchObject([{ answer: { choice: "no" } }, { isMine: true }]);
    }

    // The teacher's side of one family's talk is that family's too.
    const [, his] = copies;

    expect(JSON.stringify(await see("ida", his?.id ?? ""))).not.toContain("Ana will come.");
  });

  it("is one conversation with everything they said, whoever began, and with nobody else's", async () => {
    await ask();
    await reply("olaf", "no", "We can't pay for it.");
    await reply("rosa", "yes", "Ana will come.");

    vi.setSystemTime(Date.now() + 1000);

    await as("olaf", () =>
      changeSchool(writeToTeacher, {
        personId: school.personId(EVE),
        teacherId: school.personId(["Ida", "Vance"]),
        words: "Eve forgot the book.",
      }),
    );

    vi.setSystemTime(Date.now() + 1000);

    await as("ida", () =>
      changeSchool(sendMessage, {
        asks: { kind: "yesNo" },
        classId: school.classId("6A"),
        personIds: [school.personId(EVE)],
        words: "Can Eve bring it tomorrow?",
      }),
    );

    const listed = async (person: "ida" | "olaf") => {
      const talks = await as(person, () => askSchool(listTalks, {}));
      return talks.status === "ready" ? talks.data : [];
    };

    const openTalk = async (person: "ida" | "olaf") => {
      const talk = (await listed(person)).find(({ audience, children }) =>
        audience === null ? children.includes("Eve") : false,
      );

      const { messages } = await see(person, talk?.id ?? "");
      return messages.map(({ words }) => words);
    };

    const before = [
      "Can your child come on the trip?",
      "We can't pay for it.",
      "Eve forgot the book.",
    ];

    // While Ida may still take it back, it's nobody else's.
    await expect(openTalk("olaf")).resolves.toStrictEqual(before);
    await expect(openTalk("ida")).resolves.toStrictEqual([...before, "Can Eve bring it tomorrow?"]);

    vi.setSystemTime(Date.now() + TAKE_BACK_MS);

    await expect(openTalk("olaf")).resolves.toStrictEqual([
      ...before,
      "Can Eve bring it tomorrow?",
    ]);

    await expect(listed("olaf")).resolves.toMatchObject([
      { isNew: true, name: "Ida Vance", words: "Can Eve bring it tomorrow?" },
    ]);

    // One row for the class, and one for each family that wrote.
    await expect(listed("ida")).resolves.toMatchObject([
      { audience: null, name: "Olaf Holt" },
      { audience: null, name: "Rosa Reis" },
      { audience: { className: "6A" } },
    ]);
  });

  it("keeps what a teacher and a family said about a child closed once the child isn't theirs, whatever is opened", async () => {
    await ask();
    await reply("olaf", "no", "We can't pay for it.");

    await as("ida", () =>
      changeSchool(sendMessage, {
        asks: null,
        classId: school.classId("6A"),
        personIds: [school.personId(EVE)],
        words: "Is everything all right at home?",
      }),
    );

    vi.setSystemTime(Date.now() + TAKE_BACK_MS);

    const [letter, , direct] = await listCopies(OLAF);
    const open = (id = "") => as("ida", () => askSchool(seeThread, { deliveryId: id }));

    for (const one of [letter, direct]) {
      // oxlint-disable-next-line no-await-in-loop -- One after the other reads better when it fails.
      await expect(open(one?.id)).resolves.toMatchObject({ data: { messages: { length: 3 } } });
    }

    await leave(school.personId(EVE));

    await expect(open(direct?.id)).resolves.toMatchObject({ status: "notFound" });

    // What Ida sent to the whole class is still hers, with what they picked and not what they wrote.
    await expect(open(letter?.id)).resolves.toMatchObject({
      data: { messages: [{ answer: { choice: "no" }, words: "Can your child come on the trip?" }] },
    });
  });

  it("keeps what's about one of two children closed once that one isn't theirs", async () => {
    await ask();
    await reply("rosa", "yes", "Both will come.");

    const [letter] = await listCopies(ROSA);

    const words = async () => {
      const { messages } = await see("ida", letter?.id ?? "");
      return messages.map((said) => said.words);
    };

    await expect(words()).resolves.toStrictEqual([
      "Can your child come on the trip?",
      "Both will come.",
    ]);

    const answer = await school.within((db) =>
      db.query.schoolMessages.findFirst({ where: { senderId: school.personId(ROSA) } }),
    );

    await leave(answer?.aboutId ?? "");

    await expect(words()).resolves.toStrictEqual(["Can your child come on the trip?"]);
  });

  it("has every page a family sends of a paper, one photo after the other, and when the first came", async () => {
    await ask("file");
    const [copy] = await listCopies(ROSA);
    const deliveryId = copy?.id ?? "";
    const pages = ["front.webp", "back.pdf"];
    const answeredAt = new Date().toISOString();

    for (const pathname of pages) {
      const file = { pathname, proof: signAnswerFile({ deliveryId, pathname }) };

      // oxlint-disable-next-line no-await-in-loop -- The second page goes once the first is there.
      await as("rosa", () =>
        changeSchool(answerMessage, { choice: null, deliveryId, file, words: null }),
      );

      vi.setSystemTime(Date.now() + 60_000);
    }

    await expect(see("ida", deliveryId)).resolves.toMatchObject({
      messages: [{ answer: { papers: ["paper-0.webp", "paper-1.pdf"] }, answeredAt }],
    });

    const opened = await Promise.all(
      pages.map((_, place) =>
        as("ida", () => askSchool(seeAnswerFile, { deliveryId, place, which: "paper" })),
      ),
    );

    expect(opened).toMatchObject(pages.map((pathname) => ({ data: { pathname } })));
  });

  it("names only the children its reader may still hear about", async () => {
    await ask();
    await reply("rosa", "yes", "Both will come.");

    const [copy] = await listCopies(ROSA);

    const names = async () => {
      const { children } = await see("rosa", copy?.id ?? "");
      return children.map(({ name }) => name).toSorted();
    };

    await expect(names()).resolves.toStrictEqual(["Ana", "Leo"]);

    await school.within((db) =>
      db
        .update(tables.guardians)
        .set({ getsMessages: false, maySee: false })
        .where(eq(tables.guardians.childId, school.personId(LEO))),
    );

    await expect(names()).resolves.toStrictEqual(["Ana"]);
  });

  it("asks no model about a talk with a family that said no for one of its two children", async () => {
    await ask();
    await reply("rosa", "yes", "Both will come.");
    const [copy] = await listCopies(ROSA);

    await school.within((db) =>
      db
        .update(tables.contacts)
        .set({ language: "pt" })
        .where(eq(tables.contacts.personId, school.personId(ROSA))),
    );

    await as("ida", () =>
      changeSchool(writeInTalk, { deliveryId: copy?.id ?? "", words: "Bring lunch for both." }),
    );

    const { id: rowId } = await school.within((db) =>
      db.query.schoolMessages
        .findFirst({ where: { words: "Bring lunch for both." } })
        .then(foundRow),
    );

    const listLanguages = () =>
      listLanguagesToWrite({ rowId, schoolId: school.schoolId, tries: 1 });

    await expect(listLanguages()).resolves.toStrictEqual(["pt"]);

    const say = (child: readonly [string, string], mayUse: boolean) =>
      as("rosa", () => changeSchool(sayAiChoice, { mayUse, personId: school.personId(child) }));

    for (const child of [ANA, LEO]) {
      // oxlint-disable-next-line no-await-in-loop -- One child after the other, alone.
      await say(child, false);

      // oxlint-disable-next-line no-await-in-loop -- As above.
      await expect(listLanguages()).resolves.toStrictEqual([]);

      // oxlint-disable-next-line no-await-in-loop -- As above.
      await say(child, true);
    }
  });

  it("asks no model about what goes to a picked few when one of their families said no", async () => {
    await school.within((db) =>
      db
        .update(tables.contacts)
        .set({ language: "pt" })
        .where(eq(tables.contacts.personId, school.personId(OLAF))),
    );

    // Rosa may see Ana and gets none of her messages, and still has a say.
    await school.within((db) =>
      db
        .update(tables.guardians)
        .set({ getsMessages: false })
        .where(eq(tables.guardians.childId, school.personId(ANA))),
    );

    await as("rosa", () =>
      changeSchool(sayAiChoice, { mayUse: false, personId: school.personId(ANA) }),
    );

    const listLanguages = async (children: (readonly [string, string])[] | null) => {
      const sent = await as("ida", () =>
        changeSchool(sendMessage, {
          asks: null,
          classId: school.classId("6A"),
          personIds: children?.map((child) => school.personId(child)) ?? null,
          words: "They fought at lunch today.",
        }),
      );

      const rowId = sent.status === "ready" ? sent.data.messageId : "";
      return listLanguagesToWrite({ rowId, schoolId: school.schoolId, tries: 1 });
    };

    await expect(listLanguages([ANA, EVE])).resolves.toStrictEqual([]);
    await expect(listLanguages([LEO, EVE])).resolves.toStrictEqual(["pt"]);
    // A whole class is about nobody.
    await expect(listLanguages(null)).resolves.toStrictEqual(["pt"]);
  });

  it("takes what a family adds to its own message to the teacher it wrote to", async () => {
    const wrote = await as("rosa", () =>
      changeSchool(writeToTeacher, {
        personId: school.personId(ANA),
        teacherId: school.personId(["Ida", "Vance"]),
        words: "Ana forgot her book.",
      }),
    );

    const deliveryId = wrote.status === "ready" ? wrote.data.deliveryId : "";
    await as("rosa", () => changeSchool(writeInTalk, { deliveryId, words: "It has her name." }));

    // One talk, by the last thing said, at the address it always had.
    await expect(as("ida", () => askSchool(listTalks, {}))).resolves.toMatchObject({
      data: [{ id: deliveryId, isNew: true, words: "It has her name." }],
    });

    await expect(as("rosa", () => askSchool(listTalks, {}))).resolves.toMatchObject({
      data: [{ id: deliveryId, isNew: false, words: "It has her name." }],
    });
  });

  it("goes on with a family whose child was to change class and didn't", async () => {
    await ask();
    const [copy] = await listCopies(OLAF);

    await school.within((db) =>
      db
        .insert(tables.enrollments)
        .values({
          classId: school.classId("6A"),
          endsOn: new Date("2026-08-01"),
          gradeKey: "6",
          personId: school.personId(EVE),
          startsOn: new Date("2099-09-01"),
          whyEnded: "moved",
        }),
    );

    await expect(see("olaf", copy?.id ?? "")).resolves.toMatchObject({ canWrite: true });
  });

  it("takes no more words from a family that left in the holidays, whatever was planned for next year", async () => {
    await ask();
    const [copy] = await listCopies(OLAF);
    const personId = school.personId(EVE);

    await school.within(async (db) => {
      await db
        .update(tables.enrollments)
        .set({ endsOn: toDay(-10), startsOn: toDay(-300), whyEnded: "yearEnded" })
        .where(eq(tables.enrollments.personId, personId));

      await db
        .insert(tables.enrollments)
        .values({
          classId: school.classId("6A"),
          endsOn: toDay(-12),
          gradeKey: "6",
          personId,
          startsOn: toDay(30),
          whyEnded: "left",
        });
    });

    await expect(see("olaf", copy?.id ?? "")).resolves.toMatchObject({ canWrite: false });
  });

  it("takes no more words for a teacher who left, and never says they were sent", async () => {
    await ask();
    const [copy] = await listCopies(OLAF);
    const deliveryId = copy?.id ?? "";

    const write = () =>
      as("olaf", () => changeSchool(writeInTalk, { deliveryId, words: "One more thing" }));

    await expect(see("olaf", deliveryId)).resolves.toMatchObject({ canWrite: true });

    await school.within((db) =>
      db
        .update(tables.schoolRoles)
        .set({ endsAt: new Date() })
        .where(eq(tables.schoolRoles.personId, school.personId(["Ida", "Vance"]))),
    );

    await expect(see("olaf", deliveryId)).resolves.toMatchObject({ canWrite: false });
    await expect(write()).resolves.toStrictEqual({ reason: "nobodyToTell", status: "refused" });
  });

  it("takes no more words from a family whose child left", async () => {
    await ask();
    const [copy] = await listCopies(OLAF);
    const deliveryId = copy?.id ?? "";

    await leave(school.personId(EVE));

    await expect(see("olaf", deliveryId)).resolves.toMatchObject({ canWrite: false });

    await expect(
      as("olaf", () => changeSchool(writeInTalk, { deliveryId, words: "One more thing" })),
    ).resolves.toStrictEqual({ reason: "hasLeft", status: "refused" });
  });
});
