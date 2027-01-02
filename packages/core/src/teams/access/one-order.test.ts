import { randomUUID } from "node:crypto";
import { asc, db, eq, foundRow, matching, tables } from "@zoonk/db";
import { libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { sourceFixture } from "@zoonk/testing/fixtures/sources";
import { beforeEach, describe, expect, it } from "vitest";
import { anEmail } from "../_test-utils/an-email";
import { makeCompany } from "../_test-utils/teams-world";
import { readPolicyDocument } from "../trainings/policy-document";
import { listWaitingLessons, openWaitingLessons } from "../writing/waiting-lessons";
import { type SystemDb, everyCompanyDb, systemDb } from "./system-db";

const NAME = "Sam Lee";
const HOW_MANY = 12;

const toIds = (rows: readonly { id: string }[]) => rows.map(({ id }) => id);

describe("a list read twice", () => {
  let client: SystemDb;
  let groupId: string;
  let ids: string[];

  beforeEach(async () => {
    const { organizationId } = await makeCompany();
    client = systemDb(db, organizationId);

    const made = Array.from({ length: HOW_MANY }, () => randomUUID());
    ids = made.toSorted();

    await client
      .insert(tables.teamsPeople)
      .values(made.map((id) => ({ email: anEmail(), id, name: NAME })));

    const group = foundRow(
      await client.insert(tables.teamsGroups).values({ name: "Shop" }).returning(),
    );

    groupId = group.id;

    await client
      .insert(tables.teamsGroupPeople)
      .values(made.map((personId) => ({ groupId, joinedOn: new Date("2026-03-02"), personId })));
  });

  /** A row somebody changed is written somewhere else, so a list nobody ends comes back in another order. */
  const change = async (id: string) => {
    await client
      .update(tables.teamsPeople)
      .set({ place: randomUUID() })
      .where(matching.teamsPeople({ id }));

    await client
      .update(tables.teamsGroupPeople)
      .set({ leads: true })
      .where(matching.teamsGroupPeople({ groupId, personId: id }));
  };

  const where = { name: NAME };

  it("comes in one order, sorted by what they have alike, by nothing, or brought along", async () => {
    await change(ids[0] ?? "");
    await change(ids[5] ?? "");

    const [byName, asObject, unsorted, group, counted, everywhere] = await Promise.all([
      client.query.teamsPeople.findMany({ orderBy: (row) => [asc(row.name)], where }),
      client.query.teamsPeople.findMany({ orderBy: { name: "asc" }, where }),
      client.query.teamsPeople.findMany({ where }),
      client.query.teamsGroups.findFirst({ where: { id: groupId }, with: { people: true } }),
      client.$groups(tables.teamsGroupPeople, { by: ["personId"] }),
      everyCompanyDb(db).query.teamsPeople.findMany({ where: { id: { in: ids } } }),
    ]);

    expect(toIds(byName)).toStrictEqual(ids);
    expect(toIds(asObject)).toStrictEqual(ids);
    expect(toIds(unsorted)).toStrictEqual(ids);
    expect(group?.people.map(({ personId }) => personId)).toStrictEqual(ids);
    expect(counted.map(({ personId }) => personId)).toStrictEqual(ids);
    expect(toIds(everywhere)).toStrictEqual(ids);
  });

  it("misses nobody and shows nobody twice, a page at a time, while rows change between them", async () => {
    const pages: string[][] = [];

    for (const offset of [0, 4, 8]) {
      // oxlint-disable-next-line no-await-in-loop -- One page after the other, as somebody turns them.
      const page = await client.query.teamsPeople.findMany({
        limit: 4,
        offset,
        orderBy: (row) => [asc(row.name)],
        where,
      });

      pages.push(toIds(page));
      // oxlint-disable-next-line no-await-in-loop -- Between one page and the next.
      await change(page[0]?.id ?? "");
    }

    expect(pages.flat()).toStrictEqual(ids);
  });

  it("has the new versions of a course's lessons as the course has them", async () => {
    const { organizationId } = await makeCompany();

    const made = await Promise.all(
      ["One", "Two", "Three"].map((title) =>
        libraryLessonFixture({ organizationId, title, visibility: "private" }),
      ),
    );

    const lessonIds = made.map(({ id }) => id).toReversed();
    await openWaitingLessons(db, { lessonIds, organizationId });
    const waiting = await listWaitingLessons(db, { lessonIds, organizationId });

    expect(waiting.map(({ lessonId }) => lessonId)).toStrictEqual(lessonIds);
  });

  it("keeps the words of a document somebody signs, when its files came together", async () => {
    const { organizationId } = await makeCompany();
    const createdAt = new Date("2026-03-02");

    const sources = await Promise.all(
      ["Badges stay on.", "Visitors sign in.", "Doors stay shut."].map((extractedText) =>
        sourceFixture({
          createdAt,
          extractedText,
          kind: "upload",
          organizationId,
          visibility: "private",
        }),
      ),
    );

    const { id: documentId } = foundRow(
      await db
        .insert(tables.brandDocuments)
        .values({
          audience: "team",
          organizationId,
          origin: "upload",
          readAt: createdAt,
          state: "ready",
          title: "Code of conduct",
          url: `sources/${randomUUID()}.pdf`,
        })
        .returning(),
    );

    await db
      .insert(tables.brandDocumentSources)
      .values(sources.map(({ id: sourceId }) => ({ documentId, sourceId })));

    const read = async () => {
      const document = await readPolicyDocument(db, { documentId, organizationId });
      return document?.words;
    };

    const before = await read();

    for (const { id } of sources.toSorted((a, b) => a.id.localeCompare(b.id)).slice(0, 2)) {
      // oxlint-disable-next-line no-await-in-loop -- Each is written after the one before it.
      await db.update(tables.sources).set({ title: randomUUID() }).where(eq(tables.sources.id, id));
    }

    expect(before).toContain("Badges stay on.");
    await expect(read()).resolves.toBe(before);
  });
});
