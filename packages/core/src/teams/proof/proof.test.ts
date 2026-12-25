import { randomUUID } from "node:crypto";
import { type Filter, db, eq, foundRow, matching, tables } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { beforeAll, describe, expect, it, onTestFinished, vi } from "vitest";
import { ask, get } from "../_test-utils/ask-teams";
import { sheetOf } from "../_test-utils/files-of";
import { type Persona, type TeamsWorld, makeTeamsWorld } from "../_test-utils/teams-world";
import { endStay } from "../people/stays";
import { recordTaught } from "../required/record-taught";
import { correctProof } from "./correct-proof";
import {
  listInspectorLinks,
  makeInspectorLink,
  openInspectorLink,
  readInspectorFile,
  readInspectorLink,
  readInspectorVisit,
  stopInspectorLink,
} from "./inspector";
import { readCertificate } from "./read-certificate";

async function makeTrained(...personas: readonly Persona[]) {
  const world = await makeTeamsWorld();
  await world.db.update(tables.teamsCompanies).set({ country: "BR", region: null });

  const { id: trainingId } = foundRow(
    await world.db
      .insert(tables.teamsTrainings)
      .values({
        cardId: "br-heights",
        companyFacts: { technicalLead: { name: "Rui Prado", qualification: "Safety engineer" } },
        state: "ready",
        title: "Trabalho em altura",
      })
      .returning(),
  );

  await get(world, {
    capability: recordTaught,
    sent: {
      at: "Curitiba",
      by: "Sam Okafor",
      day: "2026-04-07",
      personIds: personas.map((persona) => world.people[persona].id),
      sheet: sheetOf(world.organizationId),
      trainingId,
    },
  });

  const proofOf = (persona: Persona) =>
    world.db.query.teamsProofs
      .findFirst({ where: { correctedBy: false, personId: world.people[persona].id, trainingId } })
      .then(foundRow);

  return { proofOf, trainingId, world };
}

function readToken(path: string): string {
  return path.split("/").at(-1) ?? "";
}

function openAll(links: readonly { path: string }[]) {
  return Promise.all(
    links.map(async ({ path }) => {
      const token = readToken(path);
      const visit = await openInspectorLink({ name: "Ana Rocha", token });
      return () => readInspectorVisit({ token, visitId: visit?.visitId ?? "" });
    }),
  );
}

describe("a proof", () => {
  it("stays when the person it names is taken off the company’s list for good", async () => {
    const { proofOf, world } = await makeTrained("carla");
    const { code, id } = await proofOf("carla");

    await db.delete(tables.teamsPeople).where(eq(tables.teamsPeople.id, world.people.carla.id));

    await expect(world.db.$count(tables.teamsProofs, eq(tables.teamsProofs.id, id))).resolves.toBe(
      1,
    );

    await expect(readCertificate(code)).resolves.toMatchObject({ name: "Carla Mendes" });
  });

  it("can’t be changed or deleted before its day, whatever asks the database", async () => {
    const { db: client, people } = await makeTeamsWorld();

    const keep = (keepUntil: Date) =>
      client
        .insert(tables.teamsProofs)
        .values({
          code: randomUUID(),
          doneOn: new Date("2020-03-20"),
          keepUntil,
          personId: people.carla.id,
          personName: "Carla Mendes",
          source: "inPerson",
          title: "Heights",
        })
        .returning()
        .then(foundRow);

    const [kept, over] = [
      await keep(new Date(Date.now() + MS_PER_DAY)),
      await keep(new Date("2025-03-20")),
    ];

    const where = { id: kept.id } satisfies Filter<"teamsProofs">;

    const answers = await Promise.allSettled([
      db
        .update(tables.teamsProofs)
        .set({ personName: "Somebody else" })
        .where(matching.teamsProofs(where))
        .returning()
        .then(foundRow),
      db.delete(tables.teamsProofs).where(matching.teamsProofs(where)).returning().then(foundRow),
      db
        .delete(tables.teamsProofs)
        .where(eq(tables.teamsProofs.id, over.id))
        .returning()
        .then(foundRow),
    ]);

    expect(answers.map(({ status }) => status)).toStrictEqual([
      "rejected",
      "rejected",
      "fulfilled",
    ]);

    await expect(client.query.teamsProofs.findFirst({ where })).resolves.toMatchObject({
      personName: "Carla Mendes",
    });
  });

  it("is corrected by a new one that says why, once, and never the day we measured", async () => {
    const { proofOf, trainingId, world } = await makeTrained("carla");
    const proof = await proofOf("carla");

    const correct = (sent: Record<string, unknown>) =>
      ask(world, { capability: correctProof, sent: { proofId: proof.id, ...sent } });

    const sent = { changes: { personName: "Carla M. Mendes" }, why: "Her whole name" };
    const answers = await Promise.all([correct(sent), correct(sent)]);
    const first = answers.find(({ status }) => status === "ready");

    expect(answers.filter((answer) => answer !== first)).toStrictEqual([
      { reason: "alreadyCorrected", status: "refused" },
    ]);

    const file = await get(world, {
      capability: readInspectorFile,
      sent: { shown: { trainingIds: [trainingId] } },
    });

    expect(file.trainings[0]?.records).toMatchObject([
      {
        corrected: "Her whole name",
        name: "Carla M. Mendes",
        signed: { how: "paper" },
        source: "inPerson",
        taught: { at: "Curitiba", by: "Sam Okafor", on: "2026-04-07" },
      },
    ]);

    const [old, now] = await Promise.all([
      readCertificate(proof.code),
      readCertificate(first?.status === "ready" ? first.data.code : ""),
    ]);

    expect(old).toMatchObject({ isCurrent: false, name: "Carla Mendes", replacedBy: now?.code });
    expect(now).toMatchObject({ isCurrent: true, name: "Carla M. Mendes", replacedBy: null });

    const here = foundRow(
      await world.db
        .insert(tables.teamsProofs)
        .values({
          code: "HERE00000000",
          doneOn: new Date("2026-04-07"),
          personId: world.people.nina.id,
          personName: "Nina Park",
          source: "here",
          title: "Harassment at work",
        })
        .returning(),
    );

    await expect(
      correct({ changes: { doneOn: "2025-01-01" }, proofId: here.id, why: "Earlier" }),
    ).resolves.toStrictEqual({ reason: "notYours", status: "refused" });
  });

  it("whose day was told wrong is good, and comes around again, from the right one", async () => {
    vi.useFakeTimers({ now: new Date("2026-06-01T15:00:00.000Z"), toFake: ["Date"] });
    onTestFinished(() => void vi.useRealTimers());

    const { proofOf, trainingId, world } = await makeTrained("carla");
    const { id, validUntil } = await proofOf("carla");

    expect(validUntil).not.toStrictEqual(new Date("2026-02-10"));

    await get(world, {
      capability: correctProof,
      sent: { changes: { taughtOn: "2024-02-10" }, proofId: id, why: "It was in February 2024" },
    });

    await expect(proofOf("carla")).resolves.toMatchObject({
      doneOn: new Date("2024-02-10"),
      taughtOn: new Date("2024-02-10"),
      validUntil: new Date("2026-02-10"),
    });

    const countOpen = () =>
      world.db.$count(
        tables.teamsWorks,
        matching.teamsWorks({
          doneOn: { isNull: true },
          personId: world.people.carla.id,
          trainingId,
        }),
      );

    await expect(countOpen()).resolves.toBe(1);

    const { id: early } = await proofOf("carla");

    await get(world, {
      capability: correctProof,
      sent: { changes: { taughtOn: "2026-05-10" }, proofId: early, why: "It was this May" },
    });

    // Good for two years again, so nobody asks for it before then.
    await expect(countOpen()).resolves.toBe(0);
  });

  it("of lessons here and a day in a room is right again when that day was typed wrong", async () => {
    const world = await makeTeamsWorld();
    const { db: client, people, refunds } = world;
    const workId = refunds.workOf("nina");

    const [work] = await client
      .update(tables.teamsWorks)
      .set({ doneOn: new Date("2026-04-20"), taughtOn: new Date("2026-04-20") })
      .where(eq(tables.teamsWorks.id, workId))
      .returning();

    await client
      .insert(tables.teamsOwnParts)
      .values({
        doneAt: new Date("2026-04-12T15:00:00Z"),
        language: "en",
        lessonId: randomUUID(),
        lessonVersion: 1,
        position: 0,
        trainingId: refunds.trainingId,
        userId: people.nina.userId,
        workId,
      });

    const { id: proofId } = foundRow(
      await client
        .insert(tables.teamsProofs)
        .values({
          code: "BOTHPARTS000",
          doneOn: new Date("2026-04-20"),
          personId: people.nina.id,
          personName: "Nina Park",
          source: "here",
          startedOn: new Date("2026-04-10"),
          taughtOn: work?.taughtOn,
          title: "First aid",
          trainingId: refunds.trainingId,
          workId,
        })
        .returning(),
    );

    const correct = (changes: object) =>
      ask(world, { capability: correctProof, sent: { changes, proofId, why: "Typed wrong" } });

    await expect(correct({ doneOn: "2026-04-02" })).resolves.toMatchObject({ reason: "notYours" });
    await expect(correct({ taughtOn: "2026-04-02" })).resolves.toMatchObject({ status: "ready" });

    const days = { doneOn: new Date("2026-04-12"), taughtOn: new Date("2026-04-02") };

    await expect(
      client.query.teamsProofs.findFirst({ where: { correctsId: proofId } }),
    ).resolves.toMatchObject(days);

    await expect(
      client.query.teamsWorks.findFirst({ where: { id: workId } }),
    ).resolves.toMatchObject(days);
  });

  it("opens by its code as people type it, with what its law wants and nothing of how they signed in", async () => {
    const { proofOf } = await makeTrained("carla");
    const { code } = await proofOf("carla");
    const typed = `${code.slice(0, 4)}-${code.slice(4, 8)} ${code.slice(8)}`.toLowerCase();
    const certificate = await readCertificate(typed);

    expect(certificate).toMatchObject({
      company: { name: "Finch Home" },
      fields: ["date", "hours", "place", "instructors", "primaryLanguage"],
      isCurrent: true,
      isOnPaper: true,
      name: "Carla Mendes",
      taught: { at: "Curitiba", by: "Sam Okafor" },
      technicalLead: { name: "Rui Prado", qualification: "Safety engineer" },
    });

    expect(certificate?.topics).toHaveLength(3);
    expect(JSON.stringify(certificate)).not.toMatch(/signedIn|personId|fileUrl/u);

    await expect(readCertificate("0000-0000-0000")).resolves.toBeNull();
  });
});

describe("an inspector's link", () => {
  let world: TeamsWorld;
  let trainingId: string;

  beforeAll(async () => {
    ({ trainingId, world } = await makeTrained("carla", "elena"));
  });

  const make = (company = world) =>
    get(company, {
      capability: makeInspectorLink,
      sent: { days: 7, shown: { trainingIds: company === world ? [trainingId] : [] } },
    });

  it("asks everybody who opens it who they are, shows only its file, and says who came", async () => {
    const link = await make();
    const token = readToken(link.path);

    await expect(readInspectorLink(token)).resolves.toStrictEqual({ company: "Finch Home" });
    await expect(openInspectorLink({ name: "  ", token })).resolves.toBeNull();

    const visits = [
      await openInspectorLink({ name: "Ana Rocha, inspector", token }),
      await openInspectorLink({ name: "Rui Costa", token }),
    ];

    const [visit] = visits;
    const file = await readInspectorVisit({ token, visitId: visit?.visitId ?? "" });

    expect(file).toMatchObject({
      company: "Finch Home",
      trainings: [
        { id: trainingId, records: [{ name: "Carla Mendes" }, { name: "Elena Petrova" }] },
      ],
    });

    const [listed] = await get(world, { capability: listInspectorLinks });

    expect(listed).toMatchObject({
      isOpen: true,
      openedBy: [{ name: "Rui Costa" }, { name: "Ana Rocha, inspector" }],
    });
  });

  it("opens nothing with a made-up visit, another link’s, or another company’s", async () => {
    const other = await makeTeamsWorld();
    const [mine, theirs] = await Promise.all([make(), make(other)]);
    const token = readToken(mine.path);
    const elsewhere = readToken(theirs.path);
    const visit = await openInspectorLink({ name: "Ana Rocha", token: elsewhere });

    const answers = await Promise.all([
      readInspectorVisit({ token, visitId: visit?.visitId ?? "" }),
      readInspectorVisit({ token, visitId: crypto.randomUUID() }),
      readInspectorVisit({ token, visitId: "' OR 1=1" }),
      readInspectorVisit({ token: "nothing", visitId: visit?.visitId ?? "" }),
    ]);

    expect(answers).toStrictEqual([null, null, null, null]);
  });

  it("shows a record as it was corrected since, and says why", async () => {
    const { proofOf, trainingId: heights, world: company } = await makeTrained("carla");

    const link = await get(company, {
      capability: makeInspectorLink,
      sent: { days: 7, shown: { trainingIds: [heights] } },
    });

    const [[read], proof] = [await openAll([link]), await proofOf("carla")];

    await get(company, {
      capability: correctProof,
      sent: {
        changes: { personName: "Carla M. Mendes" },
        proofId: proof.id,
        why: "Her whole name",
      },
    });

    const file = await read?.();

    expect(file?.trainings.flatMap(({ records }) => records)).toMatchObject([
      { corrected: "Her whole name", name: "Carla M. Mendes" },
    ]);
  });

  it("closes when it’s stopped, when its day comes and when whoever made it stops running the company", async () => {
    const [stopped, ended, made] = await Promise.all([make(), make(), make()]);

    const reads = await openAll([stopped, ended, made]);
    const [readStopped, readEnded, readMade] = reads;

    await expect(Promise.all(reads.map((read) => read()))).resolves.not.toContain(null);

    await get(world, { capability: stopInspectorLink, sent: { linkId: stopped.id } });

    await expect(readStopped?.()).resolves.toBeNull();

    vi.useFakeTimers({ toFake: ["Date"] });

    try {
      vi.setSystemTime(ended.endsAt.getTime() + 1000);

      await expect(readEnded?.()).resolves.toBeNull();
      await expect(readInspectorLink(readToken(ended.path))).resolves.toBeNull();
    } finally {
      vi.useRealTimers();
    }

    await db.transaction((tx) =>
      endStay(tx, {
        now: new Date(),
        organizationId: world.organizationId,
        personId: world.people.maya.id,
      }),
    );

    await expect(readMade?.()).resolves.toBeNull();
  });
});
