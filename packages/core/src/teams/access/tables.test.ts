import { randomUUID } from "node:crypto";
import { isPrismaUniqueConstraintError, prisma } from "@zoonk/db";
import { TEAMS_COMPANY_MODELS } from "@zoonk/db/teams-models";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { organizationFixture } from "@zoonk/testing/fixtures/orgs";
import { describe, expect, it } from "vitest";
import { makeCompany, makeTeamsWorld } from "../_test-utils/teams-world";
import { readCompany } from "../_test-utils/two-ninas";
import { systemDb } from "./system-db";

const PRIVATE = "Everything a Teams company owns is private";
const KEPT = "A proof of training is kept as it is";
const MONTH_AGO = new Date(Date.now() - 31 * 24 * 60 * 60 * 1000);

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

describe("a door to a company's tables", () => {
  it("finds and changes nobody when it's asked for nobody", async () => {
    const { organizationId } = await makeTeamsWorld();
    const { teamsPerson } = systemDb(prisma, organizationId);
    const everybody = await teamsPerson.count();
    const changed = await teamsPerson.updateMany({ data: { name: "Lost" }, where: { OR: [] } });

    const counts = await Promise.all([
      teamsPerson.count({ where: { OR: [] } }),
      teamsPerson.count({ where: { AND: [{ OR: [] }] } }),
      teamsPerson.count({ where: { groups: { some: { OR: [] } } } }),
      teamsPerson.count({ where: { NOT: { OR: [] } } }),
    ]);

    expect(everybody).toBeGreaterThan(1);
    expect(changed).toStrictEqual({ count: 0 });
    expect(counts).toStrictEqual([0, 0, 0, everybody]);
  });
});

describe("a company's tables", () => {
  it("refuse a public course, lesson, question, source, picture or document, and the same turned public", async () => {
    const { organizationId } = await makeCompany();
    const course = await courseFixture({ organizationId, visibility: "private" });

    const refused = [
      prisma.course.update({ data: { visibility: "public" }, where: { id: course.id } }),
      prisma.brandDocument.create({
        data: { organizationId, origin: "upload", title: "Pay table" },
      }),
      prisma.source.create({
        data: {
          contentHash: "a",
          fetchedAt: new Date(),
          identityKey: randomUUID(),
          kind: "upload",
          language: "en",
          organizationId,
          title: "Pay table",
        },
      }),
    ];

    const reasons = await Promise.allSettled(refused);

    expect(
      reasons.map(
        (result) => result.status === "rejected" && String(result.reason).includes(PRIVATE),
      ),
    ).toStrictEqual([true, true, true]);
  });

  it("cover every table whose rows say whose they are and whether they're public", async () => {
    const triggers = await prisma.$queryRaw<{ table: string }[]>`
      SELECT DISTINCT event_object_table AS "table" FROM information_schema.triggers
      WHERE action_statement LIKE '%refuse_public_teams_content%' ORDER BY 1`;

    const columns = await prisma.$queryRaw<{ table: string }[]>`
      SELECT DISTINCT c.table_name AS "table" FROM information_schema.columns c
      JOIN information_schema.columns o USING (table_schema, table_name)
      WHERE c.table_schema = 'public' AND o.column_name = 'organization_id'
        AND (c.column_name = 'team_only' OR c.udt_name IN ('LibraryVisibility', 'BrandDocumentAudience'))
      ORDER BY 1`;

    expect(triggers).toStrictEqual(columns);
  });

  it("belong to an organization of their kind, from the start", async () => {
    const brand = await organizationFixture({ kind: "brand" });
    const { organizationId } = await makeCompany();

    await expect(
      prisma.teamsCompany.create({
        data: {
          address: randomUUID(),
          country: "US",
          languages: ["en"],
          organizationId: brand.id,
          timeZone: "America/New_York",
        },
      }),
    ).rejects.toThrow("organization of kind teams");

    await expect(
      prisma.organization.update({ data: { kind: "brand" }, where: { id: organizationId } }),
    ).rejects.toThrow("from the start, or never");
  });

  it("never point across two companies", async () => {
    const [mine, theirs] = await Promise.all([makeTeamsWorld(), makeTeamsWorld()]);

    await expect(
      mine.db.teamsStay.create({
        data: { fromDay: new Date("2026-05-01"), personId: theirs.people.former.id },
      }),
    ).rejects.toMatchObject({ code: "P2003" });
  });

  it("keep one open stay, one open work for each course and one person for each account", async () => {
    const { db, people, refunds } = await makeTeamsWorld();
    const person = await db.teamsPerson.findFirstOrThrow({ where: { id: people.nina.id } });

    const other = await db.teamsAssignment.create({
      data: { forEveryone: true, kind: "training", trainingId: refunds.trainingId },
    });

    const twice = await Promise.allSettled([
      db.teamsStay.create({ data: { fromDay: new Date("2026-05-01"), personId: person.id } }),
      db.teamsPerson.create({ data: { name: "Nina again", userId: person.userId } }),
      db.teamsWork.create({
        data: {
          assignmentId: other.id,
          kind: "training",
          personId: person.id,
          trainingId: refunds.trainingId,
        },
      }),
    ]);

    expect(
      twice.map(
        (result) => result.status === "rejected" && isPrismaUniqueConstraintError(result.reason),
      ),
    ).toStrictEqual([true, true, true]);
  });
});

describe("a proof", () => {
  it("never changes, and goes only once its day passed, when it has none or with a list being undone", async () => {
    const { db, people } = await makeTeamsWorld();
    const { id } = people.nina;

    const [kept, passed, withThem, fromList, fromOldList] = await db.teamsProof.createManyAndReturn(
      {
        data: [
          proof(id, { keepUntil: new Date("2099-01-01") }),
          proof(id, { keepUntil: new Date("2026-01-01") }),
          proof(id),
          proof(id, { importId: randomUUID(), keepUntil: new Date("2099-01-01") }),
          {
            ...proof(id, { importId: randomUUID(), keepUntil: new Date("2099-01-01") }),
            createdAt: MONTH_AGO,
          },
        ],
      },
    );

    await expect(
      db.teamsProof.updateMany({
        data: { personName: "Somebody else" },
        where: { id: withThem?.id },
      }),
    ).rejects.toThrow(KEPT);

    await expect(db.teamsProof.deleteMany({ where: { id: kept?.id } })).rejects.toThrow(KEPT);

    await expect(db.teamsProof.deleteMany({ where: { id: fromOldList?.id } })).rejects.toThrow(
      KEPT,
    );

    await db.teamsProof.deleteMany({
      where: { id: { in: [passed?.id ?? "", withThem?.id ?? "", fromList?.id ?? ""] } },
    });

    const left = await db.teamsProof.findMany({
      orderBy: { createdAt: "desc" },
      where: { personId: id },
    });

    expect(left.map((row) => row.id)).toStrictEqual([kept?.id, fromOldList?.id]);
  });
});

describe("a company's history", () => {
  it("only grows, and goes with everything else when the company is deleted", async () => {
    const world = await makeTeamsWorld();
    const { db, organizationId, people } = world;

    const entry = await db.teamsHistory.create({
      data: {
        by: "person",
        personId: people.maya.id,
        personName: "Maya Torres",
        what: "makeGroup",
      },
    });

    await db.teamsProof.create({
      data: proof(people.nina.id, { keepUntil: new Date("2099-01-01") }),
    });

    await db.practiceRun.create({
      data: { channel: "chat", page: {}, userId: people.nina.userId },
    });

    await expect(
      db.teamsHistory.updateMany({ data: { what: "nothing" }, where: { id: entry.id } }),
    ).rejects.toThrow("only grows");

    await expect(db.teamsHistory.deleteMany({ where: { id: entry.id } })).rejects.toThrow(
      "only grows",
    );

    await prisma.organization.delete({ where: { id: organizationId } });

    const rows = await readCompany(world);

    expect(Object.keys(rows)).toHaveLength(TEAMS_COMPANY_MODELS.length);
    expect(Object.values(rows).flat()).toStrictEqual([]);
    await expect(prisma.practiceRun.count({ where: { organizationId } })).resolves.toBe(0);
  });
});
