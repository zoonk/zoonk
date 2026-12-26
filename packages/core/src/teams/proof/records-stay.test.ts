import { randomUUID } from "node:crypto";
import { del } from "@vercel/blob";
import { type TeamsProof, db, eq, foundRow, jsonAt, matching, tables } from "@zoonk/db";
import { addDays, addMonths, toIsoDay } from "@zoonk/utils/calendar-day";
import { toUTCMidnight } from "@zoonk/utils/date";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { forgetOldPractice } from "../../practice/forget-old-practice";
import { ask, get } from "../_test-utils/ask-teams";
import { markRows } from "../_test-utils/company-rows";
import { certificateOf, sheetOf } from "../_test-utils/files-of";
import { type Persona, type TeamsWorld, makeTeamsWorld } from "../_test-utils/teams-world";
import { listEveryProof } from "../data/take-out";
import { forgetOldLists } from "../joining/forget-old-lists";
import { listWhoLeft } from "../people/list-who-left";
import { seeWhoLeft } from "../people/see-who-left";
import { bringBackPerson, takeOutPerson } from "../people/take-out";
import { closeLastDays } from "../today/company-day";
import { deleteRecords } from "./delete-records";
import { answerCertificate, listSentCertificates } from "./sent-certificates";

const NOW = new Date();
const TODAY = toUTCMidnight(NOW);
const YESTERDAY = addDays(TODAY, -1);
const TOMORROW = addDays(TODAY, 1);
const THREE_YEARS = 36;

/** What's somebody's own, or only on its way to somebody. */
const MAY_GO = new Set([
  "practice_lines",
  "practice_runs",
  "teams_own_parts",
  "teams_saved_lessons",
  "teams_shown_practices",
]);

let world: TeamsWorld;

async function prove(persona: Persona, attrs: Partial<TeamsProof> = {}): Promise<string> {
  const { lawFields: _, signature: __, ...data } = { lawFields: null, signature: null, ...attrs };

  const { id } = foundRow(
    await world.db
      .insert(tables.teamsProofs)
      .values({
        code: randomUUID(),
        doneOn: new Date("2020-03-20"),
        personId: world.people[persona].id,
        personName: "As it was",
        source: "here",
        title: "Heights, long ago",
        ...data,
      })
      .returning(),
  );

  return id;
}

async function listIds(persona: Persona): Promise<Set<string>> {
  const proofs = await world.db.query.teamsProofs.findMany({
    columns: { id: true },
    where: { personId: world.people[persona].id },
  });

  return new Set(proofs.map(({ id }) => id));
}

const personId = (persona: Persona) => world.people[persona].id;

const leave = (leftOn: Date) =>
  world.db
    .update(tables.teamsPeople)
    .set({ leftOn })
    .where(eq(tables.teamsPeople.id, personId("former")));

const seeFormer = () =>
  get(world, { capability: seeWhoLeft, sent: { personId: personId("former") } });

const erase = (persona: Persona) =>
  ask(world, { as: "victor", capability: deleteRecords, sent: { personId: personId(persona) } });

describe("what a company knows of somebody's training", () => {
  beforeEach(async () => {
    vi.stubEnv("PRIVATE_BLOB_STORE_ID", "store_test");
    world = await makeTeamsWorld({ hasOwnThings: true });
  });

  it.each([{ isClosed: false }, { isClosed: true }])(
    "is all there three years after they left, closed: $isClosed",
    async ({ isClosed }) => {
      const { db: client, organizationId, refunds } = world;
      const over = { keepUntil: YESTERDAY, validUntil: YESTERDAY };

      await client
        .update(tables.teamsWorks)
        .set({ doneOn: YESTERDAY, startedOn: YESTERDAY })
        .where(eq(tables.teamsWorks.id, refunds.workOf("nina")));

      const kept = new Set([
        await prove("nina"),
        await prove("nina", over),
        await prove("nina", { cardId: "us-forklifts", ...over }),
        await prove("nina", { source: "beforeZoonk", title: "Ladders" }),
        await prove("nina", { workId: refunds.workOf("nina") }),
      ]);

      await get(world, { capability: takeOutPerson, sent: { personId: personId("nina") } });
      await get(world, { capability: takeOutPerson, sent: { personId: personId("noah") } });

      if (isClosed) {
        await client.update(tables.teamsCompanies).set({ closedAt: NOW });
      }

      const before: { mark: string | null; name: string }[] = JSON.parse(
        await markRows(organizationId),
      );

      for (const months of [1, 2, 12, 24, THREE_YEARS]) {
        const now = addDays(addMonths(NOW, months), 1);
        // oxlint-disable-next-line no-await-in-loop -- One morning after another.
        await closeLastDays({ now, organizationId });
      }

      // These two clean every company at once, so here it's the rows that grow old.
      const longAgo = addMonths(NOW, -THREE_YEARS);
      await client.update(tables.practiceRuns).set({ createdAt: longAgo });
      await client.update(tables.practiceLines).set({ createdAt: longAgo });
      await client.update(tables.teamsShownPractices).set({ until: longAgo });
      await forgetOldPractice({ now: NOW });

      const after: typeof before = JSON.parse(await markRows(organizationId));

      const moved = before.filter(
        ({ mark, name }) => after.find((one) => one.name === name)?.mark !== mark,
      );

      expect(moved.map(({ name }) => name).filter((name) => !MAY_GO.has(name))).toStrictEqual([]);
      expect(moved.map(({ name }) => name)).toContain("teams_own_parts");
      expect(vi.mocked(del)).not.toHaveBeenCalled();
      await expect(listIds("nina")).resolves.toStrictEqual(kept);

      const { records } = await get(world, {
        capability: seeWhoLeft,
        sent: { personId: personId("nina") },
      });

      expect(new Set(records.map(({ id }) => id))).toStrictEqual(kept);
    },
  );

  it("keeps past training once its list is too old to undo, with its names", async () => {
    const { db: client, pastListId } = world;
    const longAgo = addMonths(NOW, -THREE_YEARS);

    await client
      .update(tables.teamsImports)
      .set({ appliedAt: longAgo, createdAt: longAgo })
      .where(eq(tables.teamsImports.id, pastListId));

    const id = await prove("nina", { importId: pastListId, source: "beforeZoonk" });
    await forgetOldLists({ now: NOW });

    await expect(listIds("nina")).resolves.toContain(id);

    await expect(
      client.query.teamsImports.findFirst({ where: { id: pastListId } }),
    ).resolves.toMatchObject({ rows: { kind: "list" } });
  });

  it("has a certificate they sent and nobody answered, which still counts once somebody says yes", async () => {
    const { waitingCertificateId: certificateId } = world;
    await get(world, { capability: takeOutPerson, sent: { personId: personId("noah") } });
    await closeLastDays({ now: addMonths(NOW, 2), organizationId: world.organizationId });

    const sent = await get(world, { capability: listSentCertificates });
    const said = { doneOn: "2025-10-04", givenBy: null, title: "First aid", validUntil: null };

    expect(sent.map(({ id }) => id)).toContain(certificateId);

    await get(world, {
      capability: answerCertificate,
      sent: { certificateId, counts: { said, trainingId: null } },
    });

    const { records } = await get(world, {
      capability: seeWhoLeft,
      sent: { personId: personId("noah") },
    });

    expect(records.filter(({ doneOn }) => toIsoDay(doneOn) === said.doneOn)).toHaveLength(1);
  });

  it("lists whoever left while it has something of them, and brings back only the ones who just did", async () => {
    await prove("former");
    await get(world, { capability: takeOutPerson, sent: { personId: personId("noah") } });

    const listed = async () => {
      const { people } = await get(world, { capability: listWhoLeft });
      return people.map(({ canComeBack, id }) => ({ canComeBack, id }));
    };

    const [noah, former] = [
      { canComeBack: true, id: personId("noah") },
      { canComeBack: false, id: personId("former") },
    ];

    await leave(addDays(TODAY, -60));

    await world.db
      .update(tables.teamsStays)
      .set({ toDay: addDays(TODAY, -60) })
      .where(eq(tables.teamsStays.personId, former.id));

    await expect(listed()).resolves.toStrictEqual([noah, former]);
    await expect(erase("former")).resolves.toMatchObject({ data: { deleted: 1, kept: 0 } });
    await expect(listed()).resolves.toStrictEqual([noah]);
  });
});

describe("deleting the records of somebody who left", () => {
  beforeEach(async () => {
    world = await makeTeamsWorld();
  });

  it("keeps what a law still asks for, to the day, and says until when", async () => {
    const asked = await prove("former", { keepUntil: TOMORROW });
    const today = await prove("former", { keepUntil: TODAY });
    await prove("former", { keepUntil: YESTERDAY, validUntil: TOMORROW });
    await prove("former");

    const { records } = await seeFormer();
    const until = new Map(records.map(({ id, stays }) => [id, stays?.until]));

    expect(until.get(asked)).toStrictEqual(TOMORROW);
    expect([...until.values()].filter(Boolean)).toHaveLength(2);

    await expect(erase("former")).resolves.toMatchObject({ data: { deleted: 2, kept: 2 } });
    await expect(listIds("former")).resolves.toStrictEqual(new Set([asked, today]));
    await expect(seeFormer()).resolves.toMatchObject({ records: [{}, {}] });
  });

  it("keeps each as long as any part of its law may ask there, whatever the company picked", async () => {
    const doneOn = addDays(TODAY, -400);
    await world.db.update(tables.teamsCompanies).set({ region: "IL", work: [] });

    // Chicago wants 5 years and the state says nothing. An insurer's clinic wants 6, and whoever keeps its records none.
    const chicago = await prove("former", { cardId: "us-harassment-illinois", doneOn });
    const clinic = await prove("former", { cardId: "us-health-privacy", doneOn });
    await prove("former", { cardId: "us-harassment-illinois", doneOn: addDays(TODAY, -2196) });

    await erase("former");

    await expect(listIds("former")).resolves.toStrictEqual(new Set([chicago, clinic]));

    // It moved, and those are still records of Illinois' law.
    await world.db.update(tables.teamsCompanies).set({ region: "NY", work: ["forklifts"] });
    await erase("former");

    await expect(listIds("former")).resolves.toStrictEqual(new Set([chicago, clinic]));
  });

  it("keeps one whose law counts from a day nobody told us, and says which", async () => {
    await world.db.update(tables.teamsCompanies).set({ region: "TX" });

    const signed = await prove("former", {
      cardId: "us-health-privacy-texas",
      doneOn: addDays(TODAY, -4000),
    });

    await expect(seeFormer()).resolves.toMatchObject({
      records: [{ id: signed, stays: { until: null, waitsFor: "event" } }],
    });

    await expect(erase("former")).resolves.toMatchObject({ data: { deleted: 0, kept: 1 } });
  });

  it("counts from the day somebody left, where a law does", async () => {
    // Whoever ships dangerous goods has theirs kept for 90 days after they leave.
    const old = await prove("former", {
      cardId: "us-dangerous-goods",
      doneOn: addDays(TODAY, -2000),
    });

    await leave(addDays(TODAY, -60));

    await expect(seeFormer()).resolves.toMatchObject({
      records: [{ id: old, stays: { until: addDays(TODAY, 30), waitsFor: null } }],
    });

    await expect(erase("former")).resolves.toMatchObject({ data: { deleted: 0, kept: 1 } });

    await leave(addDays(TODAY, -100));

    await expect(erase("former")).resolves.toMatchObject({ data: { deleted: 1, kept: 0 } });
  });

  it("goes with every record it took the place of, and never lets a wrong one stand again", async () => {
    const first = await prove("former", { keepUntil: TOMORROW });
    const right = await prove("former", { correctsId: first });
    const wrong = await prove("former");
    await prove("former", { correctsId: wrong });

    await expect(erase("former")).resolves.toMatchObject({ data: { deleted: 1, kept: 1 } });
    await expect(listIds("former")).resolves.toStrictEqual(new Set([first, right]));
  });

  it("takes their finished courses, and a photo with the last record that stands on it", async () => {
    const { db: client, organizationId, refunds } = world;
    const [alone, shared] = [sheetOf(organizationId), sheetOf(organizationId)];
    const sent = certificateOf({ organizationId, personId: personId("nina") });
    const workId = refunds.workOf("nina");

    await client
      .update(tables.teamsWorks)
      .set({ doneOn: TODAY, signature: { sheet: { cameOn: toIsoDay(NOW), fileUrl: alone } } })
      .where(eq(tables.teamsWorks.id, workId));

    await client
      .insert(tables.teamsImports)
      .values({
        kind: "proofs",
        rows: {
          file: sent,
          kind: "certificate",
          personId: personId("nina"),
          said: { doneOn: "2025-10-04", givenBy: null, title: "First aid", validUntil: null },
        },
      });

    await prove("nina", { fileUrl: alone, workId });
    await prove("nina", { fileUrl: shared });
    await prove("marcus", { fileUrl: shared });

    await get(world, { capability: takeOutPerson, sent: { personId: personId("nina") } });

    await expect(erase("nina")).resolves.toMatchObject({ data: { deleted: 2, kept: 0 } });

    await expect(
      client.$count(tables.teamsWorks, eq(tables.teamsWorks.personId, personId("nina"))),
    ).resolves.toBe(0);

    const owed = await db.query.followUps.findMany({
      where: { RAW: (row) => jsonAt(row.input, ["files"]).contains([alone]) },
    });

    expect(owed.map(({ input }) => input)).toMatchObject([
      { files: expect.arrayContaining([alone, sent]) },
    ]);

    expect(JSON.stringify(owed)).not.toContain(shared);
  });

  it("is for an owner, of whoever left, and never of somebody who's there again", async () => {
    await prove("nina");
    await prove("former");

    await expect(erase("nina")).resolves.toMatchObject({ status: "notFound" });

    await expect(
      ask(world, { as: "maya", capability: deleteRecords, sent: { personId: personId("former") } }),
    ).resolves.toMatchObject({ status: "forbidden" });

    await get(world, { capability: bringBackPerson, sent: { personId: personId("former") } });

    await expect(erase("former")).resolves.toMatchObject({ status: "notFound" });
    await expect(listIds("former")).resolves.toHaveProperty("size", 1);
  });

  it("downloads one person's records alone", async () => {
    const id = await prove("former");
    await prove("nina");

    const { proofs } = await get(world, {
      capability: listEveryProof,
      sent: { personId: personId("former") },
    });

    expect(proofs.map((proof) => proof.id)).toStrictEqual([id]);
  });

  it("changes nothing the second time, and tells the history once", async () => {
    await prove("former");
    await erase("former");
    await erase("former");

    await expect(
      world.db.$count(
        tables.teamsHistories,
        matching.teamsHistories({ aboutId: personId("former"), what: "deleteRecords" }),
      ),
    ).resolves.toBe(1);
  });
});
