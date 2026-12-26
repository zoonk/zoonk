import { db, eq, foundRow, isNotNull, tables } from "@zoonk/db";
import { addDays } from "@zoonk/utils/calendar-day";
import { MS_PER_MINUTE, toUTCMidnight } from "@zoonk/utils/date";
import { beforeAll, describe, expect, it } from "vitest";
import { type SystemDb, systemDb } from "../access/system-db";
import { seedTeams } from "./seed-teams";

const NOW = new Date();

async function openSeeded(address: string): Promise<SystemDb> {
  const { id } = foundRow(
    await db.query.organizations.findFirst({ where: { slug: `teams-seed-${address}` } }),
  );

  return systemDb(db, id);
}

async function readWorks(client: SystemDb, title: string) {
  const works = await client.query.teamsWorks.findMany({
    // oxlint-disable-next-line zoonk/ordered-sort -- A related table's column can't be in a list.
    orderBy: { person: { name: "asc" }, round: "asc" },
    where: { training: { title } },
    with: { person: true },
  });

  return works.map(({ doneOn, person, result, round, startedOn }) => ({
    name: person.name,
    result,
    round,
    state: (doneOn && "done") ?? (startedOn ? "started" : "given"),
  }));
}

describe("the seeded companies", () => {
  let finch: SystemDb;
  let ipe: SystemDb;

  beforeAll(async () => {
    await seedTeams(NOW);
    [finch, ipe] = await Promise.all([openSeeded("finch-home"), openSeeded("clinica-ipe")]);
  }, MS_PER_MINUTE);

  it("pay like real ones: a month open at the price of each person, in their own currency", async () => {
    const months = await db.query.brandPeriods.findMany({
      columns: { closedAt: true, currency: true, personCents: true },
      orderBy: { currency: "asc" },
      where: { organization: { slug: { like: "teams-seed-%" } } },
    });

    expect(months).toStrictEqual([
      { closedAt: null, currency: "brl", personCents: 1900 },
      { closedAt: null, currency: "usd", personCents: 500 },
    ]);
  });

  it("have twelve and eight people at work today, one of them at both", async () => {
    const [atFinch, atIpe] = await Promise.all(
      [finch, ipe].map((client) =>
        client.query.teamsPeople.findMany({
          where: { leftOn: { isNull: true }, stays: { toDay: { isNull: true } } },
        }),
      ),
    );

    const accounts = new Set(atFinch?.map(({ userId }) => userId));

    expect(atFinch).toHaveLength(12);
    expect(atIpe).toHaveLength(8);

    expect(atIpe?.filter(({ userId }) => accounts.has(userId))).toMatchObject([
      { name: "Carla Mendes" },
    ]);
  });

  it("have somebody at each point of a course: given, started, not yet, passed and a year later", async () => {
    await expect(readWorks(finch, "Refunds after 30 days")).resolves.toStrictEqual([
      { name: "Aisha Bello", result: null, round: 1, state: "given" },
      { name: "Leo Martins", result: "passed", round: 1, state: "done" },
      { name: "Marcus Lee", result: "notYet", round: 1, state: "started" },
      { name: "Nina Park", result: null, round: 1, state: "started" },
      { name: "Noah Fischer", result: null, round: 1, state: "given" },
    ]);

    await expect(readWorks(finch, "Safe lifting")).resolves.toStrictEqual([
      { name: "Carla Mendes", result: null, round: 1, state: "done" },
      { name: "Daniel Cho", result: null, round: 1, state: "done" },
      { name: "Daniel Cho", result: null, round: 2, state: "given" },
      { name: "Elena Petrova", result: null, round: 1, state: "given" },
    ]);
  });

  it("have a proof for each finish, and five of eight done at the clinic", async () => {
    const [proofs, done, works] = await Promise.all([
      ipe.query.teamsProofs.findMany(),
      ipe.$count(tables.teamsWorks, isNotNull(tables.teamsWorks.doneOn)),
      ipe.$count(tables.teamsWorks),
    ]);

    expect([proofs.length, done, works]).toStrictEqual([5, 5, 8]);
    expect(proofs.every(({ textHashes }) => textHashes.length === 3)).toBe(true);
  });

  it("stay as somebody left them when they're seeded again", async () => {
    const day = addDays(toUTCMidnight(NOW), 30);

    await finch
      .update(tables.teamsPeople)
      .set({ leavesOn: day })
      .where(eq(tables.teamsPeople.name, "Nina Park"));

    await seedTeams(NOW);

    await expect(
      finch.query.teamsPeople.findMany({ where: { name: "Nina Park" } }),
    ).resolves.toMatchObject([{ leavesOn: day }]);
  });
});
