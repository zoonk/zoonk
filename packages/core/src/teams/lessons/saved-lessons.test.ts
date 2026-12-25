import { db, eq, foundRow, tables } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { describe, expect, it } from "vitest";
import { ask, get } from "../_test-utils/ask-teams";
import { type Persona, makeTeamsWorld } from "../_test-utils/teams-world";
import { readCompanyCopies } from "../data/copy-for-person";
import { KEPT_DAYS, forgetWhoLeft } from "../people/forget-who-left";
import { seeMyCourses } from "../today/see-my-courses";
import { saveGivenLesson } from "./saved-lessons";
import { seeLesson } from "./see-lesson";

async function savedWorld() {
  const world = await makeTeamsWorld();
  const { lessons, workOf } = world.refunds;
  const [first, second] = lessons;

  const save = (persona: Persona, lessonId: string | undefined, saved = true) =>
    ask(world, {
      as: persona,
      capability: saveGivenLesson,
      sent: { givenId: workOf("nina"), lessonId, saved },
    });

  const list = async () => {
    const { saved } = await get(world, { as: "nina", capability: seeMyCourses });
    return saved.map(({ lessonId }) => lessonId);
  };

  return { first: first?.id, list, save, second: second?.id, world };
}

describe("a lesson saved for later", () => {
  it("is found again in what they were given, newest first, without telling the company they began", async () => {
    const { first, list, save, second, world } = await savedWorld();
    const givenId = world.refunds.workOf("nina");

    await save("nina", first);
    await save("nina", first);
    await save("nina", second);

    const seen = await get(world, {
      as: "nina",
      capability: seeLesson,
      sent: { givenId, lessonId: first },
    });

    const work = foundRow(await world.db.query.teamsWorks.findFirst({ where: { id: givenId } }));

    expect(seen.saved).toBe(true);
    expect(work.startedOn).toBeNull();
    await expect(list()).resolves.toStrictEqual([second, first]);

    await save("nina", second, false);

    await expect(list()).resolves.toStrictEqual([first]);
  });

  it("is nobody else's to save, and closes with the course", async () => {
    const { first, list, save, world } = await savedWorld();

    await expect(save("carla", first)).resolves.toMatchObject({ status: "notFound" });
    await expect(save("nina", world.organizationId)).resolves.toMatchObject({ status: "notFound" });

    await save("nina", first);

    await world.db
      .delete(tables.teamsWorks)
      .where(eq(tables.teamsWorks.id, world.refunds.workOf("nina")));

    await expect(list()).resolves.toStrictEqual([]);
  });

  it("is in the copy of their data, and gone 30 days after they leave", async () => {
    const { first, save, world } = await savedWorld();
    const { id, userId } = world.people.nina;
    await save("nina", first);

    const [copy] = await readCompanyCopies(userId);

    expect(copy?.saved).toMatchObject([{ lesson: "The day decides" }]);

    const left = new Date(Date.now() - (KEPT_DAYS + 2) * MS_PER_DAY);

    await world.db
      .update(tables.teamsPeople)
      .set({ leftOn: left })
      .where(eq(tables.teamsPeople.id, id));

    await world.db
      .update(tables.teamsStays)
      .set({ toDay: left })
      .where(eq(tables.teamsStays.personId, id));

    await db.transaction((tx) =>
      forgetWhoLeft(tx, { now: new Date(), organizationId: world.organizationId }),
    );

    await expect(
      db.$count(tables.teamsSavedLessons, eq(tables.teamsSavedLessons.userId, userId)),
    ).resolves.toBe(0);
  });
});
