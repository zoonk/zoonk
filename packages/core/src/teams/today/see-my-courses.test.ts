import { countDatabaseStatements } from "@zoonk/testing/statement-counter";
import { beforeAll, describe, expect, it } from "vitest";
import { get } from "../_test-utils/ask-teams";
import { writtenCourse } from "../_test-utils/course-of";
import { writeOurTrainings } from "../_test-utils/our-trainings";
import { type TeamsWorld, makeTeamsWorld } from "../_test-utils/teams-world";
import { seeMyCourses } from "./see-my-courses";
import { seeToday } from "./see-today";

const READY = new Date("2026-03-02");
const YORK = "us-harassment-new-york";

/** One the company wrote, open to everybody. */
async function openOne(
  { db, organizationId }: TeamsWorld,
  { languages, title }: { languages: readonly string[]; title: string },
): Promise<string> {
  const training = await db.teamsTraining.create({ data: { isOpen: true, state: "ready", title } });

  const written = await Promise.all(
    languages.map(async (language) => ({ language, ...(await writtenCourse(organizationId)) })),
  );

  await db.teamsEdition.createMany({
    data: written.map(({ courseId, language }) => ({
      courseId,
      language,
      readyAt: READY,
      trainingId: training.id,
    })),
  });

  return training.id;
}

async function giveNina({ db, people }: TeamsWorld, trainingId: string): Promise<void> {
  const { id: assignmentId } = await db.teamsAssignment.create({
    data: { givenById: people.maya.id, kind: "training", trainingId },
  });

  await db.teamsWork.create({
    data: { assignmentId, kind: "training", personId: people.nina.id, trainingId },
  });
}

async function countBoth(world: TeamsWorld): Promise<{ courses: number; today: number }> {
  const courses = await countDatabaseStatements(() =>
    get(world, { as: "nina", capability: seeMyCourses }),
  );

  const today = await countDatabaseStatements(() =>
    get(world, { as: "nina", capability: seeToday }),
  );

  return { courses: courses.statements, today: today.statements };
}

describe("the courses on somebody's list", () => {
  let world: TeamsWorld;

  beforeAll(async () => {
    world = await makeTeamsWorld();
    await writeOurTrainings(YORK);

    await Promise.all([
      openOne(world, { languages: ["en", "es"], title: "Closing the shop" }),
      openOne(world, { languages: [], title: "Not written yet" }),

      world.db.teamsTraining.create({
        data: { cardId: YORK, isOpen: true, state: "ready", title: "Harassment at work" },
      }),

      openOne(world, { languages: ["en"], title: "Given alone" }).then((id) => giveNina(world, id)),
    ]);
  });

  it("has a law's course from ours, and leaves out one nobody can open", async () => {
    const { given, open } = await get(world, { as: "nina", capability: seeMyCourses });

    expect({
      given: given.map(({ title }) => title),
      open: open.map(({ title }) => title),
    }).toStrictEqual({
      given: ["Refunds after 30 days", "Given alone"],
      open: ["Closing the shop", "Harassment at work"],
    });

    expect(open.every(({ lessons, minutes }) => lessons > 0 && minutes > 0)).toBe(true);
  });

  it("asks the database as often for many courses as for a few", async () => {
    const few = await countBoth(world);

    const more = await Promise.all(
      Array.from({ length: 6 }, (_, index) =>
        openOne(world, { languages: ["en", "es"], title: `Course ${index}` }),
      ),
    );

    await Promise.all(more.slice(0, 3).map((id) => giveNina(world, id)));

    await expect(countBoth(world)).resolves.toStrictEqual(few);
  });
});
