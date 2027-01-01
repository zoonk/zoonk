import { db, eq, foundRow, tables } from "@zoonk/db";
import { readOurs, setLesson } from "../law-jobs";
import { type TeamsWorld } from "../teams-world";
import { type FullRead } from "./full-read";
import { takeUpLaw } from "./law-reads";

/** No other test has this one, since what fails here fails for every company there is. */
const CARD = "eu-ai-hiring";

/** Carla reads Spanish, which our course was asked for in and failed, so she has it in English. */
async function failSpanish(world: TeamsWorld): Promise<{ trainingId: string }> {
  const { db: client, people } = world;

  await client
    .update(tables.teamsCompanies)
    .set({ country: "ES", languages: ["en", "es"], region: null });

  const trainingId = await takeUpLaw(world, CARD);

  const { courses } = await readOurs(CARD);
  const spanish = foundRow(courses.find(({ language }) => language === "es"));
  await setLesson(foundRow(spanish.lessons[0]).id, { contentStatus: "failed" });

  await db
    .update(tables.teamsEditions)
    .set({ readyAt: null })
    .where(eq(tables.teamsEditions.courseId, spanish.courseId));

  await client
    .update(tables.teamsPeople)
    .set({ language: "es" })
    .where(eq(tables.teamsPeople.id, people.carla.id));

  const { id: assignmentId } = foundRow(
    await client
      .insert(tables.teamsAssignments)
      .values({ kind: "training", trainingId })
      .returning(),
  );

  await client
    .insert(tables.teamsWorks)
    .values({ assignmentId, kind: "training", personId: people.carla.id, trainingId });

  return { trainingId };
}

export const FAILED_LANGUAGE_READS: Partial<Record<string, readonly FullRead[]>> = {
  readRequired: [{ input: failSpanish, isOwnWorld: true }],
};
