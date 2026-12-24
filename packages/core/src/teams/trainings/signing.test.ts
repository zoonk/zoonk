import { prisma } from "@zoonk/db";
import { sourceFixture } from "@zoonk/testing/fixtures/sources";
import { beforeAll, describe, expect, it } from "vitest";
import { ask, get } from "../_test-utils/ask-teams";
import { type Persona, type TeamsWorld, makeTeamsWorld } from "../_test-utils/teams-world";
import { give } from "../giving/give";
import { seeWhatsLeft, signPolicy } from "../required/finish-mine";
import { listProgress } from "../results/see-progress";
import { seeToday } from "../today/see-today";
import { seeTraining } from "./see-training";
import { askToSign, setCoursePolicy } from "./signing";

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

    const document = await prisma.brandDocument.create({
      data: {
        audience: "team",
        organizationId,
        origin: "upload",
        readAt: new Date(),
        sources: { create: { sourceId: source.id } },
        state: "ready",
        title: "Code of conduct",
        url: `sources/${source.id}.pdf`,
      },
    });

    return { documentId: document.id, sourceId: source.id };
  }

  const findOpen = async (persona: Persona, trainingId: string) =>
    world.db.teamsWork.findFirst({
      where: { doneOn: null, personId: world.people[persona].id, trainingId },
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

    // The same press twice is one thing to sign.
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

    // Nobody signs a part of something: used without a page nobody could read, it can't be signed.
    await world.db.teamsHistory.create({
      data: { aboutId: documentId, by: "person", what: "skipUnreadPages" },
    });

    await expect(
      ask(world, { capability: setCoursePolicy, sent: { documentId, trainingId } }),
    ).resolves.toMatchObject({ reason: "documentUnread" });

    await world.db.teamsHistory.create({
      data: { aboutId: documentId, by: "person", what: "addDocumentFile" },
    });

    const work = await findOpen("nina", trainingId);
    const today = await get(world, { as: "nina", capability: seeToday });

    expect(today.open.find(({ id }) => id === work?.id)).toMatchObject({
      nextLessonId: null,
      title: "Code of conduct",
      waitsFor: "signature",
    });

    await expect(sign("nina", work?.id ?? "")).resolves.toStrictEqual({ isDone: true });

    await prisma.source.update({ data: { extractedText: SECOND }, where: { id: sourceId } });

    const seen = await get(world, { capability: seeTraining, sent: { trainingId } });

    expect(seen.policy).toMatchObject({ isOld: true, words: FIRST });

    // Whoever only writes can't ask people for anything, unless they keep it right.
    await world.db.teamsTraining.updateMany({
      data: { keeperId: null },
      where: { id: trainingId },
    });

    await expect(
      ask(world, { as: "writer", capability: setCoursePolicy, sent: { documentId, trainingId } }),
    ).resolves.toMatchObject({ reason: "keeperOnly" });

    await get(world, { capability: setCoursePolicy, sent: { documentId, trainingId } });

    const again = await findOpen("nina", trainingId);

    const ofNoah = await world.db.teamsWork.findMany({
      where: { personId: world.people.noah.id, trainingId },
    });

    // Noah never signed the first words, so the one he has is enough.
    expect(ofNoah).toHaveLength(1);
    expect(again?.id).not.toBe(work?.id);

    await expect(sign("nina", again?.id ?? "")).resolves.toStrictEqual({ isDone: true });
    await expect(findOpen("nina", trainingId)).resolves.toBeNull();

    const proofs = await world.db.teamsProof.findMany({
      orderBy: { createdAt: "asc" },
      where: { personId: world.people.nina.id, trainingId },
    });

    const texts = await world.db.teamsText.findMany({
      where: { hash: { in: proofs.flatMap(({ textHashes }) => textHashes) } },
    });

    expect(
      proofs.map(({ textHashes }) => texts.find(({ hash }) => hash === textHashes[0])?.words),
    ).toStrictEqual([FIRST, SECOND]);

    const { people } = await get(world, {
      as: "leo",
      capability: listProgress,
      sent: { trainingId },
    });

    expect(people.find(({ id }) => id === world.people.nina.id)?.signed).toStrictEqual({
      on: expect.any(Date) as Date,
      version: texts.find(({ words }) => words === SECOND)?.createdAt,
    });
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
      await prisma.source.update({ data: { extractedText }, where: { id: sourceId } });
      // oxlint-disable-next-line no-await-in-loop -- The same.
      await get(world, { capability: setCoursePolicy, sent: { documentId, trainingId } });
    }

    const again = await findOpen("marcus", trainingId);
    await sign("marcus", again?.id ?? "");

    await expect(findOpen("marcus", trainingId)).resolves.toBeNull();
  });

  it("is one more part of a course, for whoever hasn't finished it", async () => {
    const { db, people, refunds } = world;
    const { trainingId } = refunds;
    const { documentId } = await addDocument(FIRST);
    const doneOn = new Date("2026-04-08");

    await db.teamsWork.updateMany({
      data: { doneOn },
      where: { personId: people.leo.id, trainingId },
    });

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
      db.teamsWork.findFirst({ where: { personId: people.leo.id, trainingId } }),
    ).resolves.toMatchObject({ doneOn });
  });
});
