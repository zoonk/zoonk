import { db, eq, foundRow, tables } from "@zoonk/db";
import { addLaw } from "../../required/add-law";
import { toBrief } from "../../trainings/brief";
import { get } from "../ask-teams";
import { readOurs, setLesson } from "../law-jobs";
import { type TeamsWorld } from "../teams-world";
import { type FullRead } from "./full-read";
import { giveOne } from "./give-one";
import { takeUpLaw } from "./law-reads";

/** No other test has these, since our course on a law is the same one for every company there is. */
const CARD = "eu-ai-hiring";
const UNWRITTEN_CARD = "eu-cyber-directors";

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

/** Given, and none of our course on its law is there yet. */
async function giveUnwritten(world: TeamsWorld): Promise<Record<string, never>> {
  const { db: client } = world;
  await client.update(tables.teamsCompanies).set({ country: "ES", region: null });

  const { id: trainingId } = await get(world, {
    capability: addLaw,
    sent: { cardId: UNWRITTEN_CARD },
  });

  await client.insert(tables.teamsAssignments).values({ kind: "training", trainingId });
  return {};
}

export const UNWRITTEN_READS: Partial<Record<string, readonly FullRead[]>> = {
  listRequired: [{ input: giveUnwritten, isOwnWorld: true }],
  readRequired: [{ input: failSpanish, isOwnWorld: true }],
};
