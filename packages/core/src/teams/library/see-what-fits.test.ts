import { randomUUID } from "node:crypto";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { describe, expect, it } from "vitest";
import { get } from "../_test-utils/ask-teams";
import { makeCourse } from "../_test-utils/teams-courses";
import { type Persona, type TeamsWorld, makeTeamsWorld } from "../_test-utils/teams-world";
import { changeBrief } from "../trainings/brief";
import { changeTraining } from "../trainings/change-training";
import { startCourse } from "../trainings/start-course";
import { takeLibraryCourse } from "../trainings/take-library-course";
import { seeWhatFits } from "./see-what-fits";

async function findYours(world: TeamsWorld, { title }: { title: string }): Promise<string[]> {
  const { organizationId } = world;
  const { trainingId } = world.draft;

  await db.transaction((tx) =>
    changeBrief(tx, { change: () => ({ words: "" }), organizationId, trainingId }),
  );

  await db
    .update(tables.teamsTrainings)
    .set({ title })
    .where(eq(tables.teamsTrainings.id, trainingId));

  const fits = await get(world, { as: "writer", capability: seeWhatFits, sent: { trainingId } });
  return fits.flatMap((fit) => (fit.kind === "yours" ? fit.trainingId : []));
}

describe("what a company has already for a need", () => {
  it("is its own course on it, never one that only shares a word or the draft itself", async () => {
    const world = await makeTeamsWorld();
    const { trainingId } = world.refunds;

    const { title } = foundRow(
      await db.query.teamsTrainings.findFirst({ where: { id: trainingId } }),
    );

    await expect(findYours(world, { title: `${title}, at the counter` })).resolves.toStrictEqual([
      trainingId,
    ]);

    await expect(findYours(world, { title: "Parking the van" })).resolves.toStrictEqual([]);
  });

  it("is theirs once they took one of ours, by any name, and ours while there's more of it to take", async () => {
    const world = await makeTeamsWorld();
    const subject = `Zymurgy${randomUUID().slice(0, 8)}`;
    const { trainingId } = world.draft;

    const { chapterIds, courseId } = await makeCourse({
      chapters: [["Yeast"], ["Hops"]],
      organizationId: null,
    });

    await db.update(tables.courses).set({ title: subject }).where(eq(tables.courses.id, courseId));

    await world.db
      .update(tables.teamsTrainings)
      .set({ title: subject })
      .where(eq(tables.teamsTrainings.id, trainingId));

    const see = () => get(world, { as: "writer", capability: seeWhatFits, sent: { trainingId } });

    const take = (sent: { chapterIds?: string[]; title: string }) =>
      get(world, { as: "writer", capability: takeLibraryCourse, sent: { courseId, ...sent } });

    await expect(see()).resolves.toMatchObject([{ kind: "library", title: subject }]);

    await take({ chapterIds: chapterIds.slice(0, 1), title: "The first part" });

    await expect(see()).resolves.toMatchObject([{ kind: "library", title: subject }]);

    const taken = await take({ title: "Brewing here" });

    await expect(see()).resolves.toMatchObject([
      { kind: "yours", title: "Brewing here", trainingId: taken.trainingId },
    ]);
  });

  it("leaves no draft behind once ours is taken from it, unless somebody put something in it", async () => {
    const world = await makeTeamsWorld();
    const { chapterIds, courseId } = await makeCourse({ organizationId: null });

    const draft = async () => {
      const { trainingId } = await get(world, {
        as: "writer",
        capability: startCourse,
        sent: { requestId: randomUUID(), title: "Excel", words: "Excel for everyday work" },
      });

      return trainingId;
    };

    const take = async (insteadOf: string, as: Persona = "writer") => {
      await get(world, {
        as,
        capability: takeLibraryCourse,
        sent: { chapterIds, courseId, insteadOf, title: "Excel" },
      });

      const { state } = foundRow(
        await db.query.teamsTrainings.findFirst({ where: { id: insteadOf } }),
      );

      return state;
    };

    await expect(take(await draft())).resolves.toBe("retired");

    const renamed = await draft();

    await get(world, {
      as: "writer",
      capability: changeTraining,
      sent: { title: "Our Excel", trainingId: renamed },
    });

    await expect(take(renamed)).resolves.toBe("draft");

    // A colleague who takes ours from it doesn't put away what somebody else asked for.
    await expect(take(await draft(), "maya")).resolves.toBe("draft");

    // Its lessons are being written.
    await expect(take(world.draft.trainingId)).resolves.toBe("draft");
  });
});
