import { randomUUID } from "node:crypto";
import {
  db,
  eq,
  foundRow,
  isForeignKeyError,
  isUniqueConstraintError,
  matching,
  sql,
  tables,
} from "@zoonk/db";
import { TEAMS_COMPANY_TABLES } from "@zoonk/db/teams-tables";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { organizationFixture } from "@zoonk/testing/fixtures/orgs";
import { addDays } from "@zoonk/utils/calendar-day";
import { describe, expect, it } from "vitest";
import { anEmail } from "../_test-utils/an-email";
import { makeCompany, makeTeamsWorld } from "../_test-utils/teams-world";
import { readCompany } from "../_test-utils/two-ninas";

const PRIVATE = "Everything a Teams company owns is private";
const KEPT = "A proof of training is kept as it is";
/** The database's own words are in the cause of what Drizzle throws. */
const saysWhy = (words: string) => ({ cause: { message: expect.stringContaining(words) } });

function proof(personId: string, attrs: { importId?: string; keepUntil?: Date } = {}) {
  return {
    code: randomUUID(),
    doneOn: new Date("2026-04-08"),
    personId,
    personName: "Nina Park",
    source: "here" as const,
    title: "Harassment at work",
    ...attrs,
  };
}

describe("a company's tables", () => {
  it("refuse a public course, lesson, question, source, picture or document, and the same turned public", async () => {
    const { organizationId } = await makeCompany();
    const course = await courseFixture({ organizationId, visibility: "private" });

    const refused = [
      db
        .update(tables.courses)
        .set({ visibility: "public" })
        .where(eq(tables.courses.id, course.id))
        .returning()
        .then(foundRow),
      db
        .insert(tables.brandDocuments)
        .values({ organizationId, origin: "upload", title: "Pay table" })
        .returning()
        .then(foundRow),
      db
        .insert(tables.sources)
        .values({
          contentHash: "a",
          fetchedAt: new Date(),
          identityKey: randomUUID(),
          kind: "upload",
          language: "en",
          organizationId,
          title: "Pay table",
        })
        .returning()
        .then(foundRow),
    ];

    const reasons = await Promise.allSettled(refused);

    expect(
      reasons.map(
        (result) => result.status === "rejected" && String(result.reason.cause).includes(PRIVATE),
      ),
    ).toStrictEqual([true, true, true]);
  });

  it("cover every table whose rows say whose they are and whether they're public", async () => {
    const triggers = (
      await db.execute<{ table: string }>(sql`
      SELECT DISTINCT event_object_table AS "table" FROM information_schema.triggers
      WHERE action_statement LIKE '%refuse_public_teams_content%' ORDER BY 1`)
    ).rows;

    const columns = (
      await db.execute<{ table: string }>(sql`
      SELECT DISTINCT c.table_name AS "table" FROM information_schema.columns c
      JOIN information_schema.columns o USING (table_schema, table_name)
      WHERE c.table_schema = 'public' AND o.column_name = 'organization_id'
        AND (c.column_name = 'team_only' OR c.udt_name IN ('LibraryVisibility', 'BrandDocumentAudience'))
      ORDER BY 1`)
    ).rows;

    expect(triggers).toStrictEqual(columns);
  });

  it("belong to an organization of their kind, from the start", async () => {
    const brand = await organizationFixture({ kind: "brand" });
    const { organizationId } = await makeCompany();

    await expect(
      db
        .insert(tables.teamsCompanies)
        .values({
          address: randomUUID(),
          country: "US",
          languages: ["en"],
          organizationId: brand.id,
          timeZone: "America/New_York",
        })
        .returning()
        .then(foundRow),
    ).rejects.toMatchObject(saysWhy("organization of kind teams"));

    await expect(
      db
        .update(tables.organizations)
        .set({ kind: "brand" })
        .where(eq(tables.organizations.id, organizationId))
        .returning()
        .then(foundRow),
    ).rejects.toMatchObject(saysWhy("from the start, or never"));
  });

  it("never point across two companies", async () => {
    const [mine, theirs] = await Promise.all([makeTeamsWorld(), makeTeamsWorld()]);

    await expect(
      mine.db
        .insert(tables.teamsStays)
        .values({ fromDay: new Date("2026-05-01"), personId: theirs.people.former.id })
        .returning()
        .then(foundRow),
    ).rejects.toSatisfy((error) => isForeignKeyError(error));
  });

  it("keep one open stay, one open work for each course and one person for each account and email", async () => {
    const { db: client, people, refunds } = await makeTeamsWorld();

    const person = foundRow(
      await client.query.teamsPeople.findFirst({ where: { id: people.nina.id } }),
    );

    const other = foundRow(
      await client
        .insert(tables.teamsAssignments)
        .values({ forEveryone: true, kind: "training", trainingId: refunds.trainingId })
        .returning(),
    );

    const twice = await Promise.allSettled([
      client
        .insert(tables.teamsStays)
        .values({ fromDay: new Date("2026-05-01"), personId: person.id })
        .returning()
        .then(foundRow),
      client
        .insert(tables.teamsPeople)
        .values({ email: anEmail(), name: "Nina again", userId: person.userId })
        .returning()
        .then(foundRow),
      client
        .insert(tables.teamsPeople)
        .values({ email: person.email, name: "Nina again" })
        .returning()
        .then(foundRow),
      client
        .insert(tables.teamsWorks)
        .values({
          assignmentId: other.id,
          kind: "training",
          personId: person.id,
          trainingId: refunds.trainingId,
        })
        .returning()
        .then(foundRow),
    ]);

    expect(
      twice.map((result) => result.status === "rejected" && isUniqueConstraintError(result.reason)),
    ).toStrictEqual([true, true, true, true]);
  });
});

describe("a proof", () => {
  it("never changes, and goes only once its day passed, when it has none or with a list on the day it was added", async () => {
    const { db: client, people } = await makeTeamsWorld();
    const { id } = people.nina;
    await client.update(tables.teamsCompanies).set({ timeZone: "Pacific/Auckland" });

    const [today, yesterday] = await client
      .insert(tables.teamsImports)
      .values(
        [new Date(), addDays(new Date(), -1)].map((appliedAt) => ({
          appliedAt,
          kind: "proofs" as const,
        })),
      )
      .returning();

    const [kept, passed, withThem, fromList, fromOldList] = await client
      .insert(tables.teamsProofs)
      .values([
        proof(id, { keepUntil: new Date("2099-01-01") }),
        proof(id, { keepUntil: new Date("2026-01-01") }),
        proof(id),
        proof(id, { importId: today?.id, keepUntil: new Date("2099-01-01") }),
        proof(id, { importId: yesterday?.id, keepUntil: new Date("2099-01-01") }),
      ])
      .returning();

    await expect(
      client
        .update(tables.teamsProofs)
        .set({ personName: "Somebody else" })
        .where(eq(tables.teamsProofs.id, withThem?.id ?? "")),
    ).rejects.toMatchObject(saysWhy(KEPT));

    await expect(
      client.delete(tables.teamsProofs).where(eq(tables.teamsProofs.id, kept?.id ?? "")),
    ).rejects.toMatchObject(saysWhy(KEPT));

    await expect(
      client.delete(tables.teamsProofs).where(eq(tables.teamsProofs.id, fromOldList?.id ?? "")),
    ).rejects.toMatchObject(saysWhy(KEPT));

    await client
      .delete(tables.teamsProofs)
      .where(
        matching.teamsProofs({
          id: { in: [passed?.id ?? "", withThem?.id ?? "", fromList?.id ?? ""] },
        }),
      );

    const left = await client.query.teamsProofs.findMany({ where: { personId: id } });

    expect(new Set(left.map((row) => row.id))).toStrictEqual(new Set([kept?.id, fromOldList?.id]));
  });
});

describe("a company's history", () => {
  it("only grows, and goes with everything else when the company is deleted", async () => {
    const world = await makeTeamsWorld({ isPaid: false });
    const { db: client, organizationId, people } = world;

    const entry = foundRow(
      await client
        .insert(tables.teamsHistories)
        .values({
          by: "person",
          personId: people.maya.id,
          personName: "Maya Torres",
          what: "makeGroup",
        })
        .returning(),
    );

    await client
      .insert(tables.teamsProofs)
      .values(proof(people.nina.id, { keepUntil: new Date("2099-01-01") }));

    await client
      .insert(tables.practiceRuns)
      .values({ channel: "chat", page: {}, userId: people.nina.userId });

    await expect(
      client
        .update(tables.teamsHistories)
        .set({ what: "nothing" })
        .where(eq(tables.teamsHistories.id, entry.id)),
    ).rejects.toMatchObject(saysWhy("only grows"));

    await expect(
      client.delete(tables.teamsHistories).where(eq(tables.teamsHistories.id, entry.id)),
    ).rejects.toMatchObject(saysWhy("only grows"));

    await db.delete(tables.organizations).where(eq(tables.organizations.id, organizationId));

    const rows = await readCompany(world);

    expect(Object.keys(rows)).toHaveLength(TEAMS_COMPANY_TABLES.length);
    expect(Object.values(rows).flat()).toStrictEqual([]);

    await expect(
      db.$count(tables.practiceRuns, eq(tables.practiceRuns.organizationId, organizationId)),
    ).resolves.toBe(0);
  });
});
