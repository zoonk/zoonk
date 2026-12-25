import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { sourceFixture } from "@zoonk/testing/fixtures/sources";
import { beforeAll, describe, expect, it, onTestFinished, vi } from "vitest";
import { ask, get } from "../_test-utils/ask-teams";
import { type Persona, type TeamsWorld, makeTeamsWorld } from "../_test-utils/teams-world";
import { listEveryProof, listSignedWords } from "../data/take-out";
import { give } from "../giving/give";
import { readInspectorFile } from "../proof/inspector";
import { getCompanyDay } from "../required/_utils/today";
import { seeWhatsLeft, signPolicy } from "../required/finish-mine";
import { listProgress } from "../results/see-progress";
import { seeToday } from "../today/see-today";
import { seeTraining } from "./see-training";
import { askToSign, setCoursePolicy } from "./signing";

const NEW_YORK = { timeZone: "America/New_York" };
const FIRST = "Badges stay on inside. Visitors sign in at the desk.";
const SECOND = "Badges stay on inside. Visitors sign in on the tablet.";

describe("a document people read and sign", () => {
  let world: TeamsWorld;

  beforeAll(async () => {
    world = await makeTeamsWorld();
  });

  async function addDocument(text: string) {
    const { organizationId } = world;

    const source = await sourceFixture({
      extractedText: text,
      kind: "upload",
      organizationId,
      title: "Code of conduct",
      visibility: "private",
    });

    const document = foundRow(
      await db
        .insert(tables.brandDocuments)
        .values({
          audience: "team",
          organizationId,
          origin: "upload",
          readAt: new Date(),
          state: "ready",
          title: "Code of conduct",
          url: `sources/${source.id}.pdf`,
        })
        .returning(),
    );

    await db
      .insert(tables.brandDocumentSources)
      .values({ documentId: document.id, sourceId: source.id });

    return { documentId: document.id, sourceId: source.id };
  }

  const findOpen = async (persona: Persona, trainingId: string) =>
    world.db.query.teamsWorks.findFirst({
      where: { doneOn: { isNull: true }, personId: world.people[persona].id, trainingId },
    });

  const sign = async (persona: Persona, workId: string) => {
    const { name, policy } = await get(world, {
      as: persona,
      capability: seeWhatsLeft,
      sent: { workId },
    });

    return get(world, {
      as: persona,
      capability: signPolicy,
      sent: { how: "tap", name, textHash: policy?.hash, workId },
    });
  };

  it("is given with no lessons, is done once it's signed, and its new words are signed again", async () => {
    const { documentId, sourceId } = await addDocument(FIRST);
    const sent = { documentId };
    const { trainingId } = await get(world, { as: "writer", capability: askToSign, sent });

    await expect(get(world, { capability: askToSign, sent })).resolves.toStrictEqual({
      trainingId,
    });

    await get(world, {
      capability: give,
      sent: {
        by: null,
        everyMonths: null,
        to: { groupIds: [world.groupId("Support")], kind: "some", personIds: [] },
        what: { kind: "training", trainingId },
        whoeverJoins: true,
      },
    });

    await world.db
      .insert(tables.teamsHistories)
      .values({ aboutId: documentId, by: "person", what: "skipUnreadPages" });

    await expect(
      ask(world, { capability: setCoursePolicy, sent: { documentId, trainingId } }),
    ).resolves.toMatchObject({ reason: "documentUnread" });

    await world.db
      .insert(tables.teamsHistories)
      .values({ aboutId: documentId, by: "person", what: "addDocumentFile" });

    const work = await findOpen("nina", trainingId);
    const today = await get(world, { as: "nina", capability: seeToday });

    expect(today.open.find(({ id }) => id === work?.id)).toMatchObject({
      nextLessonId: null,
      title: "Code of conduct",
      waitsFor: "signature",
    });

    await expect(sign("nina", work?.id ?? "")).resolves.toStrictEqual({ isDone: true });

    await db
      .update(tables.sources)
      .set({ extractedText: SECOND })
      .where(eq(tables.sources.id, sourceId));

    const seen = await get(world, { capability: seeTraining, sent: { trainingId } });

    expect(seen.policy).toMatchObject({ isOld: true, words: FIRST });

    await world.db
      .update(tables.teamsTrainings)
      .set({ keeperId: null })
      .where(eq(tables.teamsTrainings.id, trainingId));

    await expect(
      ask(world, { as: "writer", capability: setCoursePolicy, sent: { documentId, trainingId } }),
    ).resolves.toMatchObject({ reason: "keeperOnly" });

    await get(world, { capability: setCoursePolicy, sent: { documentId, trainingId } });

    const again = await findOpen("nina", trainingId);

    const ofNoah = await world.db.query.teamsWorks.findMany({
      where: { personId: world.people.noah.id, trainingId },
    });

    expect(ofNoah).toHaveLength(1);
    expect(again?.id).not.toBe(work?.id);

    await expect(sign("nina", again?.id ?? "")).resolves.toStrictEqual({ isDone: true });
    await expect(findOpen("nina", trainingId)).resolves.toBeUndefined();

    const proofs = await world.db.query.teamsProofs.findMany({
      orderBy: { createdAt: "asc" },
      where: { personId: world.people.nina.id, trainingId },
    });

    const texts = await world.db.query.teamsTexts.findMany({
      where: { hash: { in: proofs.flatMap(({ textHashes }) => textHashes) } },
    });

    expect(
      proofs.map(({ textHashes }) => texts.find(({ hash }) => hash === textHashes[0])?.words),
    ).toStrictEqual([FIRST, SECOND]);

    const file = await get(world, {
      capability: readInspectorFile,
      sent: { shown: { trainingIds: [trainingId] } },
    });

    const wordsOf = new Map(file.words.map(({ hash, words }) => [hash, words]));

    const signed = file.trainings[0]?.records.map(({ signed: how, trainingVersion }) => [
      trainingVersion,
      wordsOf.get(how?.textHash ?? ""),
    ]);

    expect(new Map(signed as [number, string][])).toStrictEqual(
      new Map([
        [1, FIRST],
        [2, SECOND],
      ]),
    );

    const { proofs: taken } = await get(world, { capability: listEveryProof });

    const numbered = await Promise.all(
      taken
        .filter((proof) => proof.personId === world.people.nina.id && proof.signedText)
        .map(async ({ signedText }) => {
          const sentAfter = { after: (signedText ?? 0) - 1 };
          return get(world, { capability: listSignedWords, sent: sentAfter });
        }),
    );

    expect(numbered.map(({ text }) => text?.words)).toStrictEqual([FIRST, SECOND]);

    const { people } = await get(world, {
      as: "leo",
      capability: listProgress,
      sent: { trainingId },
    });

    expect(people.find(({ id }) => id === world.people.nina.id)?.signed).toStrictEqual({
      on: getCompanyDay(NEW_YORK, new Date()),
      version: getCompanyDay(
        NEW_YORK,
        texts.find(({ words }) => words === SECOND)?.createdAt ?? new Date(0),
      ),
    });
  });

  it("is signed on the company's day, whatever day it is by then elsewhere", async () => {
    vi.useFakeTimers({ now: new Date("2026-06-02T02:30:00Z"), toFake: ["Date"] });
    onTestFinished(() => void vi.useRealTimers());

    const { documentId } = await addDocument(FIRST);
    const { trainingId } = await get(world, { capability: askToSign, sent: { documentId } });

    await get(world, {
      capability: give,
      sent: {
        by: null,
        everyMonths: null,
        to: { groupIds: [], kind: "some", personIds: [world.people.priya.id] },
        what: { kind: "training", trainingId },
        whoeverJoins: true,
      },
    });

    const work = await findOpen("priya", trainingId);
    await sign("priya", work?.id ?? "");

    const { trainings } = await get(world, {
      capability: readInspectorFile,
      sent: { shown: { trainingIds: [trainingId] } },
    });

    expect(trainings[0]?.records).toMatchObject([
      { doneOn: "2026-06-01", signed: { how: "tap", on: "2026-06-01" } },
    ]);
  });

  it("is signed once by whoever hadn't yet signed its new words when they changed again", async () => {
    const { documentId, sourceId } = await addDocument(FIRST);
    const { trainingId } = await get(world, { capability: askToSign, sent: { documentId } });

    await get(world, {
      capability: give,
      sent: {
        by: null,
        everyMonths: null,
        to: { groupIds: [], kind: "some", personIds: [world.people.marcus.id] },
        what: { kind: "training", trainingId },
        whoeverJoins: true,
      },
    });

    const first = await findOpen("marcus", trainingId);
    await sign("marcus", first?.id ?? "");

    for (const extractedText of [SECOND, `${SECOND} Leave by the back door.`]) {
      // oxlint-disable-next-line no-await-in-loop -- One change after another.
      await db.update(tables.sources).set({ extractedText }).where(eq(tables.sources.id, sourceId));
      // oxlint-disable-next-line no-await-in-loop -- The same.
      await get(world, { capability: setCoursePolicy, sent: { documentId, trainingId } });
    }

    const again = await findOpen("marcus", trainingId);
    await sign("marcus", again?.id ?? "");

    await expect(findOpen("marcus", trainingId)).resolves.toBeUndefined();
  });

  it("is one more part of a course, for whoever hasn't finished it", async () => {
    const { db: client, people, refunds } = world;
    const { trainingId } = refunds;
    const { documentId } = await addDocument(FIRST);
    const doneOn = new Date("2026-04-08");

    await client
      .update(tables.teamsWorks)
      .set({ doneOn })
      .where(matching.teamsWorks({ personId: people.leo.id, trainingId }));

    await get(world, {
      as: "writer",
      capability: setCoursePolicy,
      sent: { documentId, trainingId },
    });

    const left = await get(world, {
      as: "nina",
      capability: seeWhatsLeft,
      sent: { workId: refunds.workOf("nina") },
    });

    expect(left.waitsFor).toContain("signature");

    await expect(
      client.query.teamsWorks.findFirst({ where: { personId: people.leo.id, trainingId } }),
    ).resolves.toMatchObject({ doneOn });
  });
});
