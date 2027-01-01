import { db, eq, foundRow, tables } from "@zoonk/db";
import { toBrief } from "../../trainings/brief";
import { readOurs, setLesson } from "../law-jobs";
import { type TeamsWorld } from "../teams-world";
import { type FullRead } from "./full-read";
import { giveOne } from "./give-one";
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

  const { courses, id } = await readOurs(CARD);
  const spanish = foundRow(courses.find(({ language }) => language === "es"));
  await setLesson(foundRow(spanish.lessons[0]).id, { contentStatus: "failed" });
  const asked = [{ at: new Date().toISOString(), courseId: spanish.courseId }];

  await db
    .update(tables.teamsTrainings)
    .set({ brief: toBrief({ asked }) })
    .where(eq(tables.teamsTrainings.id, id));

  await db
    .update(tables.teamsEditions)
    .set({ readyAt: null })
    .where(eq(tables.teamsEditions.courseId, spanish.courseId));

  await client
    .update(tables.teamsPeople)
    .set({ language: "es" })
    .where(eq(tables.teamsPeople.id, people.carla.id));

  await giveOne(world, { personId: people.carla.id, trainingId });
  return { trainingId };
}

export const FAILED_LANGUAGE_READS: Partial<Record<string, readonly FullRead[]>> = {
  readRequired: [{ input: failSpanish, isOwnWorld: true }],
};
