import { randomUUID } from "node:crypto";
import { eq, foundRow, tables } from "@zoonk/db";
import { forbidAi } from "@zoonk/testing/forbid-ai";
import { beforeEach, describe, expect, it } from "vitest";
import { type Persona, type SchoolWorld, makeSchoolWorld } from "../_test-utils/school-world";
import { type SchoolsDb } from "../access/in-schools";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { workInSchool } from "../access/work-in-school";
import { recordAiChoice, sayAiChoice, seeAiChoice, seeAiNoes } from "./family-no";
import { familySaidNo } from "./may-use-ai";

describe("a family's no to AI", { timeout: 60_000 }, () => {
  let world: SchoolWorld;
  let personId: string;
  let motherId: string;
  let otherId: string;

  const atHome = async <T>(run: (db: SchoolsDb) => Promise<T>) => {
    const done = await workInSchool(world.home.schoolId, async ({ db }) => ({
      row: await run(db),
    }));

    if (!done) {
      throw new Error("No school");
    }

    return done.row;
  };

  const say = (mayUse: boolean) =>
    world.as("mother", () => changeSchool(sayAiChoice, { mayUse, personId }));

  const record = (adultId: string, mayUse: boolean, who: Persona = "office") =>
    world.as(who, () => changeSchool(recordAiChoice, { adultId, mayUse, personId }));

  const seeAsMother = () => world.as("mother", () => askSchool(seeAiChoice, { personId }));
  const seeAsOffice = () => world.as("office", () => askSchool(seeAiNoes, { personId }));
  const isNo = () => atHome((db) => familySaidNo(db, personId));

  /** Another adult of the same child's. */
  const addAdult = (maySee: boolean) =>
    atHome(async (db) => {
      const adult = foundRow(
        await db
          .insert(tables.schoolPeople)
          .values({ familyName: "Vane", givenName: "Otto", searchName: "otto vane" })
          .returning(),
      );

      await db
        .insert(tables.guardians)
        .values({ adultId: adult.id, childId: personId, maySee, relation: "father" });

      return adult.id;
    });

  beforeEach(async () => {
    forbidAi();
    world = await makeSchoolWorld();
    ({ personId } = world.home);
    otherId = await addAdult(true);

    const mother = await atHome((db) =>
      db.query.guardians
        .findFirst({ where: { childId: personId, relation: "mother" } })
        .then(foundRow),
    );

    motherId = mother.adultId;
  }, 60_000);

  it("counts at once, and is taken back by whoever said it", async () => {
    await expect(isNo()).resolves.toBe(false);

    await say(false);

    await expect(isNo()).resolves.toBe(true);
    await expect(seeAsMother()).resolves.toMatchObject({ data: { isMine: true, isOther: false } });

    await say(true);

    await expect(isNo()).resolves.toBe(false);
    await expect(seeAsMother()).resolves.toMatchObject({ data: { isMine: false } });
  });

  it("stands beside another adult's, whose yes takes back only their own", async () => {
    await Promise.all([say(false), record(otherId, false)]);

    await expect(seeAsOffice()).resolves.toMatchObject({ data: { adults: [] } });

    await say(true);

    await expect(isNo()).resolves.toBe(true);

    const seen = await seeAsMother();

    expect(seen).toMatchObject({ data: { isMine: false, isOther: true } });
    // One adult never learns from us what another said.
    expect(JSON.stringify(seen)).not.toContain("Otto");

    await expect(seeAsOffice()).resolves.toMatchObject({
      data: { adults: [{ id: motherId }], noes: [{ adultId: otherId, name: "Otto Vane" }] },
    });

    await record(otherId, true);

    await expect(isNo()).resolves.toBe(false);
  });

  it("is written down only for an adult who may see the child, and says in the history who said it", async () => {
    const hidden = await addAdult(false);

    const refused = await Promise.all(
      [hidden, randomUUID(), personId].map((adultId) => record(adultId, false)),
    );

    expect(refused).toStrictEqual(
      Array.from({ length: 3 }, () => ({ reason: "notTheirAdult", status: "refused" })),
    );

    await record(otherId, false);

    const history = await atHome((db) =>
      db.query.schoolHistories.findMany({ where: { capability: "recordAiChoice", personId } }),
    );

    expect(history).toMatchObject([
      { after: { answer: "no", name: "Otto Vane" }, before: { answer: "yes" } },
    ]);
  });

  it("follows a child whose two records were joined, and can still be taken back", async () => {
    const twin = await atHome((db) =>
      db
        .insert(tables.schoolPeople)
        .values({ familyName: "Moss", givenName: "Ava", searchName: "ava moss" })
        .returning()
        .then(foundRow),
    );

    await say(false);

    await atHome(async (db) => {
      await db
        .update(tables.schoolConsents)
        .set({ personId: twin.id })
        .where(eq(tables.schoolConsents.personId, personId));

      await db
        .update(tables.schoolPeople)
        .set({ mergedIntoId: personId })
        .where(eq(tables.schoolPeople.id, twin.id));
    });

    await expect(isNo()).resolves.toBe(true);
    await expect(seeAsMother()).resolves.toMatchObject({ data: { isMine: true } });

    await say(true);

    await expect(isNo()).resolves.toBe(false);
  });
});
