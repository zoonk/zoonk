import { eq, matching, tables } from "@zoonk/db";
import { give } from "../giving/give";
import { addLaw } from "../required/add-law";
import { readOurCourse } from "../required/read-our-course";
import { get } from "./ask-teams";
import { listLawJobs } from "./law-jobs";
import { type TeamsWorld, makeTeamsWorld } from "./teams-world";

/** Who works at the made-up company, without whoever left or waits to come in. */
export const EVERYBODY = 10;

type Place = { country?: string; languages?: string[]; region?: string };

/** A company with the law on its list, in order, and nobody given it. */
export async function companyWith(cardId: string, place: Place = {}) {
  const world = await makeTeamsWorld();

  if (Object.keys(place).length > 0) {
    await world.db.update(tables.teamsCompanies).set(place);
  }

  const { id: trainingId } = await get(world, { capability: addLaw, sent: { cardId } });

  // What a law wants of the company first is another test's.
  await world.db
    .update(tables.teamsTrainings)
    .set({ state: "ready" })
    .where(eq(tables.teamsTrainings.id, trainingId));

  return { trainingId, world };
}

type With = Awaited<ReturnType<typeof companyWith>>;

export function giveIt({ trainingId, world }: With, sent: Record<string, unknown> = {}) {
  return get(world, {
    capability: give,
    sent: {
      by: null,
      to: { kind: "everyone" },
      what: { kind: "training", trainingId },
      whoeverJoins: true,
      ...sent,
    },
  });
}

export function listWorks({ trainingId, world }: With, personId?: string) {
  return world.db.query.teamsWorks.findMany({
    columns: { dueOn: true, id: true, personId: true },
    where: { trainingId, ...(personId && { personId }) },
  });
}

export function countTold(world: TeamsWorld) {
  return world.db.$count(tables.teamsMessages, matching.teamsMessages({ kind: "given" }));
}

export async function readAsks(cardId: string) {
  const ours = await readOurCourse({ cardId, locale: "en" });
  return { course: ours?.course, jobs: (await listLawJobs(cardId)).length };
}

export const BRAZIL = { country: "BR", languages: ["pt"], region: undefined };
export const BRITAIN = { country: "GB", languages: ["en"], region: "ENG" };
