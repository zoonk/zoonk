import { db, foundRow, tables } from "@zoonk/db";
import { observeDatabaseQueries } from "@zoonk/testing/statement-counter";
import { describe, expect, it } from "vitest";
import { makeTeamsWorld } from "../_test-utils/teams-world";
import { systemDb } from "./system-db";

describe("a transaction's one connection", () => {
  it("runs what's asked side by side one after another", async () => {
    const { organizationId } = await makeTeamsWorld();

    const { overlaps, result } = await observeDatabaseQueries(() =>
      db.transaction((tx) => {
        const door = systemDb(tx, organizationId);

        return Promise.all([
          door.$count(tables.teamsPeople),
          door.query.teamsPeople.findMany({ columns: { id: true } }),
          door.insert(tables.teamsGroups).values({ name: "Bakers" }).returning().then(foundRow),
        ]);
      }),
    );

    const [count, people, group] = result;

    expect(overlaps).toStrictEqual([]);
    expect(people).toHaveLength(count);
    expect(group).toMatchObject({ name: "Bakers", organizationId });
  });

  it("saves nothing one of several writes sends after another one failed", async () => {
    const { organizationId } = await makeTeamsWorld();
    const failed = Promise.withResolvers<null>();
    const late = Promise.withResolvers<unknown>();

    const saving = db.transaction((tx) => {
      const door = systemDb(tx, organizationId);
      const save = (name: string) => door.insert(tables.teamsGroups).values({ name }).returning();

      const slow = async () => {
        await save("First");
        await failed.promise;
        await save("Late");
      };

      const writing = slow();
      writing.then(late.resolve, late.reject);
      return Promise.all([writing, Promise.reject(new Error("Out of stock"))]);
    });

    await expect(saving).rejects.toThrow("Out of stock");

    failed.resolve(null);

    await expect(late.promise).rejects.toMatchObject({ cause: { message: /has ended/u } });

    await expect(
      systemDb(db, organizationId).query.teamsGroups.findMany({
        where: { name: { in: ["First", "Late"] } },
      }),
    ).resolves.toStrictEqual([]);
  });
});
