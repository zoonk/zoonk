import { randomUUID } from "node:crypto";
import { translateCompanyWords } from "@zoonk/ai/tasks/teams/translate-company-words";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { taskResult } from "@zoonk/testing/task-result";
import { describe, expect, it, vi } from "vitest";
import { listOwed } from "../../_test-utils/follow-ups";
import { findLawCard } from "../../requirements/requirements";
import { ask, get } from "../_test-utils/ask-teams";
import { certificateOf } from "../_test-utils/files-of";
import { startPaying } from "../_test-utils/paying-team";
import { type TeamsWorld, makeTeamsWorld } from "../_test-utils/teams-world";
import { companyDb } from "../access/company-db";
import { previewGiving } from "../giving/preview-giving";
import { addWordsLanguage } from "../languages/add-words-language";
import { readWordsToWrite, saveWrittenWords, writeWordLines } from "../languages/write-words";
import { endStay } from "../people/stays";
import { readInspectorFile } from "../proof/inspector";
import { readCertificate } from "../proof/read-certificate";
import {
  answerCertificate,
  listSentCertificates,
  seeMyCertificates,
  sendCertificate,
} from "../proof/sent-certificates";
import { seeHome } from "../results/see-home";
import { giveMissing } from "../work/give-missing";
import { keepText } from "../work/texts";
import { sayWordsRead, seeCompanyWords, seeWhatsLeft, signPolicy } from "./finish-mine";
import { answerQuestionToMe, askAboutTraining, seeQuestionsToMe } from "./questions";
import { readRequired } from "./read-required";
import { saveLawPart } from "./save-law-part";

const MINUTE = 60;
const POLICY = "Tell Leo or Elena, in person or in writing. Nobody can punish you for telling.";

async function makeChicago(minutes: number) {
  const world = await makeTeamsWorld();
  const { elena, leo, nina } = world.people;

  await world.db.update(tables.teamsCompanies).set({ region: "IL" });

  const policyHash = await keepText(world.db, {
    kind: "policy",
    language: "en",
    title: "Respect",
    words: POLICY,
  });

  const { id: trainingId } = foundRow(
    await world.db
      .insert(tables.teamsTrainings)
      .values({
        answererId: leo.id,
        cardId: "us-harassment-illinois",
        companyFacts: { words: { reportingChannel: "The form by the lockers" } },
        otherAnswererId: elena.id,
        policyHash,
        state: "ready",
        title: "Harassment at work",
      })
      .returning(),
  );

  await world.db
    .insert(tables.teamsEditions)
    .values({ courseId: randomUUID(), language: "en", readyAt: new Date(), trainingId });

  await world.db
    .insert(tables.teamsAssignments)
    .values({ forEveryone: true, kind: "training", trainingId });

  await db.transaction((tx) =>
    giveMissing(tx, {
      now: new Date(),
      organizationId: world.organizationId,
      personIds: [nina.id],
    }),
  );

  const work = foundRow(
    await world.db.query.teamsWorks.findFirst({ where: { personId: nina.id, trainingId } }),
  );

  await world.db
    .insert(tables.teamsOwnParts)
    .values({
      doneAt: new Date(),
      language: "en",
      lessonId: randomUUID(),
      lessonVersion: 1,
      position: 0,
      seconds: minutes * MINUTE,
      textHash: "words",
      trainingId,
      userId: nina.userId,
      workId: work.id,
    });

  return { policyHash, trainingId, workId: work.id, world };
}

function whatsLeft(world: TeamsWorld, workId: string) {
  return get(world, { as: "nina", capability: seeWhatsLeft, sent: { workId } });
}

async function readTheirWords(world: TeamsWorld, workId: string) {
  const { hash: textHash } = await get(world, {
    as: "nina",
    capability: seeCompanyWords,
    sent: { workId },
  });

  return {
    said: await get(world, { as: "nina", capability: sayWordsRead, sent: { textHash, workId } }),
    textHash,
  };
}

describe("what’s left after the lessons", () => {
  it("is what her company wrote, before anything else, and words it changed are read again", async () => {
    const { trainingId, workId, world } = await makeChicago(171);

    await expect(whatsLeft(world, workId)).resolves.toMatchObject({
      waitsFor: ["companyWords", "signature"],
    });

    const { said, textHash } = await readTheirWords(world, workId);

    expect(said).toStrictEqual({ isDone: false });
    await expect(whatsLeft(world, workId)).resolves.toMatchObject({ waitsFor: ["signature"] });

    await world.db
      .update(tables.teamsTrainings)
      .set({ companyFacts: { words: { reportingChannel: "Ask for Elena at the desk" } } })
      .where(eq(tables.teamsTrainings.id, trainingId));

    await expect(whatsLeft(world, workId)).resolves.toMatchObject({
      waitsFor: ["companyWords", "signature"],
    });

    await expect(
      ask(world, { as: "nina", capability: sayWordsRead, sent: { textHash, workId } }),
    ).resolves.toStrictEqual({ reason: "wordsChanged", status: "refused" });
  });

  it("is the time her city fixes and her company’s policy, and signing alone doesn’t end it", async () => {
    const { policyHash, workId, world } = await makeChicago(38);
    const left = await whatsLeft(world, workId);

    expect(left).toMatchObject({
      answerers: [{ name: "Leo Martins" }, { name: "Elena Petrova" }],
      isDone: false,
      part: { words: { reportingChannel: "The form by the lockers" } },
      policy: { hash: policyHash, words: POLICY },
      time: { done: 38, least: 120 },
      waitsFor: ["companyWords", "time", "signature"],
    });

    const sign = { how: "typed", name: "Nina Park", workId };

    await expect(
      ask(world, {
        as: "nina",
        capability: signPolicy,
        sent: { ...sign, textHash: "what it said before" },
      }),
    ).resolves.toStrictEqual({ reason: "wordsChanged", status: "refused" });

    await expect(
      get(world, { as: "nina", capability: signPolicy, sent: { ...sign, textHash: policyHash } }),
    ).resolves.toStrictEqual({ isDone: false });

    await readTheirWords(world, workId);

    await expect(whatsLeft(world, workId)).resolves.toMatchObject({ waitsFor: ["time"] });
  });

  it("ends with a finger’s signature, and the company hears the time was reached, never how long", async () => {
    const { policyHash, trainingId, workId, world } = await makeChicago(171);

    const { textHash: wordsHash } = await readTheirWords(world, workId);

    const drawn = {
      drawing: "M10 60 L40 20 L70 90",
      how: "drawn",
      name: "Nina Park",
      textHash: policyHash,
      workId,
    };

    await expect(
      ask(world, {
        as: "nina",
        capability: signPolicy,
        sent: { ...drawn, drawing: "<script>alert(1)</script>" },
      }),
    ).resolves.toMatchObject({ status: "invalid" });

    await expect(
      get(world, { as: "nina", capability: signPolicy, sent: drawn }),
    ).resolves.toStrictEqual({ isDone: true });

    const after = await whatsLeft(world, workId);

    expect(after).toMatchObject({ isDone: true, waitsFor: [] });
    expect(after.code).toMatch(/^[\dA-Z]{12}$/u);

    const proof = foundRow(await world.db.query.teamsProofs.findFirst({ where: { workId } }));

    const { drawing, how, name, textHash } = drawn;

    expect(proof).toMatchObject({
      minimumMet: true,
      signature: { policy: { drawing, how, name, textHash } },
      textHashes: ["words", wordsHash, policyHash],
    });

    const { words } = await get(world, { capability: readInspectorFile, sent: { shown: {} } });

    expect(words.map((text) => text.words)).toContain("The form by the lockers");

    const seen = await get(world, { capability: readRequired, sent: { trainingId } });

    // On its own, since a random code or id can hold the same digits.
    expect(JSON.stringify([seen, proof])).not.toMatch(/\b(?:171|10260)\b/u);
  });
});

const SPANISH =
  "Cuéntaselo a Leo o a Elena, en persona o por escrito. Nadie puede castigarte por contarlo.";

function mockSpanish() {
  vi.mocked(translateCompanyWords).mockImplementation(
    async ({ lines }) =>
      taskResult({
        lines: lines.map((line) => (line === POLICY ? SPANISH : `es ${line}`)),
      }) as unknown as Awaited<ReturnType<typeof translateCompanyWords>>,
  );
}

async function writeInSpanish({ trainingId, world }: { trainingId: string; world: TeamsWorld }) {
  const given = { language: "es" as const, organizationId: world.organizationId, trainingId };
  const asked = foundRow(await readWordsToWrite(given));

  const lines = await Promise.all(
    asked.calls.map((call) =>
      writeWordLines({
        language: "es",
        lines: call,
        organizationId: world.organizationId,
        workflowRunId: "run",
      }),
    ),
  );

  await saveWrittenWords({ ...given, asked, lines: lines.flat() });
}

describe("what her company wrote, when she reads another language", () => {
  it("is told to whoever gives the course, is written with one press, and is what she signs", async () => {
    mockSpanish();
    const { policyHash, trainingId, workId, world } = await makeChicago(171);
    await startPaying(world);
    const { nina } = world.people;
    const { name } = foundRow(findLawCard("us-harassment-illinois"));

    await world.db
      .update(tables.teamsTrainings)
      .set({ title: name.en })
      .where(eq(tables.teamsTrainings.id, trainingId));

    await world.db
      .update(tables.teamsPeople)
      .set({ language: "es" })
      .where(eq(tables.teamsPeople.id, nina.id));

    const preview = () =>
      get(world, {
        capability: previewGiving,
        sent: { to: { kind: "everyone" }, what: { kind: "training", trainingId } },
      });

    const readers = [{ language: "es", names: ["Nina Park"], people: 1, state: "missing" }];

    await expect(preview()).resolves.toMatchObject({
      words: { hasPolicy: true, language: "en", readers },
    });

    const home = await get(world, { capability: seeHome, sent: {} });

    expect(home.decisions).toContainEqual(
      expect.objectContaining({ id: trainingId, kind: "otherLanguage" }),
    );

    const remindsNina = async () => {
      const { remind } = await get(world, { capability: readRequired, sent: { trainingId } });
      return remind.people.some(({ id }) => id === nina.id);
    };

    await expect(remindsNina()).resolves.toBe(false);

    // Until it's there she has the company's own words, which say which language they're in.
    await expect(whatsLeft(world, workId)).resolves.toMatchObject({
      ownPolicy: null,
      policy: { language: "en", words: POLICY },
    });

    const press = () =>
      get(world, { capability: addWordsLanguage, sent: { language: "es", trainingId } });

    await expect(press()).resolves.toStrictEqual({ state: "onItsWay" });
    await expect(press()).resolves.toStrictEqual({ state: "onItsWay" });
    await expect(listOwed(world.people.maya.userId)).resolves.toHaveLength(1);

    await writeInSpanish({ trainingId, world });

    await expect(preview()).resolves.toMatchObject({ words: null });
    await expect(remindsNina()).resolves.toBe(true);

    const left = await whatsLeft(world, workId);

    expect(left).toMatchObject({
      ownPolicy: { language: "en", words: POLICY },
      part: { language: "es", words: { reportingChannel: "es The form by the lockers" } },
      policy: { language: "es", words: SPANISH },
    });

    const { textHash } = await readTheirWords(world, workId);
    const signed = left.policy?.hash ?? "";

    await expect(
      get(world, {
        as: "nina",
        capability: signPolicy,
        sent: { how: "tap", name: "Nina Park", textHash: signed, workId },
      }),
    ).resolves.toStrictEqual({ isDone: true });

    const proof = foundRow(await world.db.query.teamsProofs.findFirst({ where: { workId } }));

    // Both are kept: what she read, and what her company says it said.
    expect(proof).toMatchObject({ signature: { policy: { language: "es", of: policyHash } } });
    expect(proof.textHashes).toStrictEqual(expect.arrayContaining([textHash, signed, policyHash]));

    await expect(readCertificate(proof.code, "es")).resolves.toMatchObject({ title: name.es });
  });

  it("counts for nothing once the company changes its policy", async () => {
    mockSpanish();
    const { trainingId, workId, world } = await makeChicago(171);

    await world.db
      .update(tables.teamsPeople)
      .set({ language: "es" })
      .where(eq(tables.teamsPeople.id, world.people.nina.id));

    await writeInSpanish({ trainingId, world });

    await get(world, {
      capability: saveLawPart,
      sent: {
        policy: { language: "en", title: "Respect", words: "Tell Maya from now on." },
        trainingId,
      },
    });

    await expect(whatsLeft(world, workId)).resolves.toMatchObject({
      ownPolicy: null,
      policy: { language: "en", words: "Tell Maya from now on." },
    });
  });
});

describe("a question about a course", () => {
  it("goes to the one she picked, with no name when she leaves it off, and the answer finds her", async () => {
    const { trainingId, world } = await makeChicago(1);

    const question = {
      noteId: randomUUID(),
      showsName: false,
      toId: world.people.elena.id,
      trainingId,
      words: "What if it's about Leo?",
    };

    await expect(
      ask(world, {
        as: "nina",
        capability: askAboutTraining,
        sent: { ...question, toId: world.people.maya.id },
      }),
    ).resolves.toStrictEqual({ status: "notFound" });

    const { id } = await get(world, { as: "nina", capability: askAboutTraining, sent: question });

    const mine = async (as: "elena" | "leo") => {
      const { questions } = await get(world, { as, capability: seeQuestionsToMe });
      return questions.find((asked) => asked.id === id);
    };

    await expect(mine("leo")).resolves.toBeUndefined();

    await expect(mine("elena")).resolves.toMatchObject({
      from: null,
      title: "Harassment at work",
      words: question.words,
    });

    await get(world, {
      as: "elena",
      capability: answerQuestionToMe,
      sent: { answer: "Then come to me.", questionId: id },
    });

    const owed = await world.db.query.teamsMessages.findMany({ where: { about: id } });

    expect(Object.fromEntries(owed.map(({ kind, personId }) => [kind, personId]))).toStrictEqual({
      answer: world.people.nina.id,
      question: world.people.elena.id,
    });
  });
});

describe("a question that’s about whoever else answers", () => {
  it("never reaches them, whoever runs the company, nor when the one she picked leaves", async () => {
    const { trainingId, world } = await makeChicago(1);
    const { elena, leo, nina } = world.people;

    await world.db
      .update(tables.teamsPeople)
      .set({ role: "runs" })
      .where(eq(tables.teamsPeople.id, leo.id));

    const words = "What if it's about Leo?";

    const { id } = await get(world, {
      as: "nina",
      capability: askAboutTraining,
      sent: { noteId: randomUUID(), showsName: true, toId: elena.id, trainingId, words },
    });

    const whatLeoSees = async () => {
      const client = companyDb(db, {
        organizationId: world.organizationId,
        personId: leo.id,
        reach: { kind: "everyone" },
      });

      const answers = [
        await client.query.teamsNotes.findMany(),
        await get(world, { as: "leo", capability: seeHome }),
        await get(world, { as: "leo", capability: seeQuestionsToMe }),
      ];

      return JSON.stringify(answers);
    };

    await expect(whatLeoSees()).resolves.not.toContain(words);

    await db.transaction((tx) =>
      endStay(tx, { now: new Date(), organizationId: world.organizationId, personId: elena.id }),
    );

    await expect(whatLeoSees()).resolves.not.toContain(words);

    await expect(
      world.db.query.teamsMessages.findFirst({ where: { about: id, personId: nina.id } }),
    ).resolves.toMatchObject({ kind: "answer" });
  });
});

describe("a certificate from another school", () => {
  const said = {
    doneOn: "2025-09-14",
    givenBy: "Hudson Safety School",
    title: "Forklift operator",
    validUntil: null,
  };

  it("may be from this morning where somebody works, though it’s still yesterday elsewhere", async () => {
    vi.useFakeTimers({ now: new Date("2026-12-24T15:30:00Z"), toFake: ["Date"] });
    const world = await makeTeamsWorld();
    const { id: personId } = world.people.nina;

    await world.db
      .update(tables.teamsPeople)
      .set({ timeZone: "Asia/Tokyo" })
      .where(eq(tables.teamsPeople.id, personId));

    const url = certificateOf({ organizationId: world.organizationId, personId });

    const send = (doneOn: string) =>
      ask(world, {
        as: "nina",
        capability: sendCertificate,
        sent: { said: { ...said, doneOn }, url },
      });

    await expect(send("2026-12-26")).resolves.toStrictEqual({
      reason: "notYet",
      status: "refused",
    });

    await expect(send("2026-12-25")).resolves.toMatchObject({ status: "ready" });

    const waiting = await get(world, { capability: listSentCertificates });
    const counts = { said: { ...said, doneOn: "2026-12-25" }, trainingId: null };

    const accept = (certificateId?: string) =>
      ask(world, { capability: answerCertificate, sent: { certificateId, counts } });

    const isHers = ({ person }: (typeof waiting)[number]) => person.id === personId;

    // Whoever sent the other one works in New York, where that day hasn't come.
    await expect(accept(waiting.find((sent) => !isHers(sent))?.id)).resolves.toStrictEqual({
      reason: "notYet",
      status: "refused",
    });

    await expect(accept(waiting.find((sent) => isHers(sent))?.id)).resolves.toMatchObject({
      data: { added: true },
      status: "ready",
    });
  });

  it("counts once somebody says yes, by the law’s own dates, and one photo is one certificate", async () => {
    const world = await makeTeamsWorld();
    const { nina, noah } = world.people;
    const { organizationId } = world;
    const file = certificateOf({ organizationId, personId: nina.id });

    const send = (as: "nina" | "noah", url = file) =>
      ask(world, { as, capability: sendCertificate, sent: { said, url } });

    await expect(send("noah")).resolves.toStrictEqual({ status: "notFound" });

    const answers = await Promise.all([send("nina"), send("nina")]);

    expect(answers.map(({ status }) => status).toSorted()).toStrictEqual(["ready", "refused"]);

    // The same photo by other words is the same photo: turning one down could take the other's with it.
    const { pathname } = new URL(file);
    const other = `https://elsewhere.private.blob.vercel-storage.com${pathname}`;

    const aliases = [`${file}?again=1`, `${file}#again`, other, file.replace("teams-", "teams%2D")];
    const again = await Promise.all(aliases.map((url) => send("nina", url)));

    expect(again).toStrictEqual(aliases.map(() => ({ reason: "alreadySent", status: "refused" })));

    const waiting = await get(world, { capability: listSentCertificates });
    const hers = waiting.find(({ person }) => person.id === nina.id);

    expect(hers).toMatchObject({ ...said, person: { name: "Nina Park" } });

    await expect(
      world.db.$count(tables.teamsProofs, eq(tables.teamsProofs.personId, nina.id)),
    ).resolves.toBe(0);

    const accept = (doneOn: string) =>
      ask(world, {
        capability: answerCertificate,
        sent: {
          certificateId: hers?.id,
          counts: { said: { ...said, doneOn }, trainingId: world.forklifts.trainingId },
        },
      });

    await expect(accept("2062-09-14")).resolves.toMatchObject({ status: "refused" });
    await expect(accept(said.doneOn)).resolves.toMatchObject({ status: "ready" });

    await expect(
      world.db.query.teamsProofs.findFirst({ where: { personId: nina.id } }),
    ).resolves.toMatchObject({
      cardId: "us-forklifts",
      confirmedBy: "Maya Torres",
      fileUrl: file,
      source: "elsewhere",
      validUntil: new Date("2028-09-14"),
    });

    const { certificates } = await get(world, { as: "nina", capability: seeMyCertificates });

    expect(certificates).toMatchObject([
      { code: null, isWaiting: false, title: "Forklift operator", validUntil: "2028-09-14" },
    ]);

    await expect(get(world, { as: "noah", capability: seeMyCertificates })).resolves.toMatchObject({
      certificates: [
        { isWaiting: true, title: "First aid" },
        { isWaiting: true, title: "First aid" },
        { isWaiting: false, title: "First aid" },
      ],
    });

    expect(noah.id).not.toBe(nina.id);
  });

  it("that doesn’t count goes, with its photo and what it said", async () => {
    const world = await makeTeamsWorld();

    const answer = await get(world, {
      capability: answerCertificate,
      sent: { certificateId: world.sentCertificateId, counts: null },
    });

    expect(answer).toStrictEqual({ added: false });

    await expect(listOwed(world.people.maya.userId)).resolves.toMatchObject([
      { input: { files: [expect.stringContaining(world.people.noah.id)] }, kind: "removeFiles" },
    ]);

    await expect(
      world.db.query.teamsImports.findFirst({ where: { id: world.sentCertificateId } }),
    ).resolves.toMatchObject({ rows: null });
  });
});
