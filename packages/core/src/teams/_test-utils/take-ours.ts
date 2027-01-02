import { randomUUID } from "node:crypto";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { MS_PER_HOUR } from "@zoonk/utils/date";
import { give } from "../giving/give";
import { finishWork, startWork } from "../work/finish-work";
import { get } from "./ask-teams";
import { type TeamsWorld } from "./teams-world";

const AFTERNOON = 15;

/** Somebody is given a law's course of ours, once it's written, and does all of it that day. */
export async function takeOurs(
  { trainingId, world }: { trainingId: string; world: TeamsWorld },
  { day, personId }: { day: Date; personId: string },
): Promise<void> {
  await get(world, {
    capability: give,
    sent: {
      by: null,
      to: { groupIds: [], kind: "some", personIds: [personId] },
      what: { kind: "training", trainingId },
      whoeverJoins: false,
    },
  });

  const { id: workId } = foundRow(
    await world.db.query.teamsWorks.findFirst({
      where: { doneOn: { isNull: true }, personId, trainingId },
    }),
  );

  const person = await world.db.query.teamsPeople.findFirst({ where: { id: personId } });
  const userId = foundRow(person?.userId);

  const now = new Date(day.getTime() + AFTERNOON * MS_PER_HOUR);
  const { organizationId } = world;

  await db.transaction((tx) =>
    startWork(tx, { language: "en", now, organizationId, plannedMinutes: 18, workId }),
  );

  await world.db
    .insert(tables.teamsOwnParts)
    .values({
      doneAt: now,
      language: "en",
      lessonId: randomUUID(),
      lessonVersion: 1,
      position: 0,
      seconds: 1080,
      trainingId,
      userId,
      workId,
    });

  await world.db
    .update(tables.teamsWorks)
    .set({ result: "passed" })
    .where(eq(tables.teamsWorks.id, workId));

  await db.transaction((tx) => finishWork(tx, { now, organizationId, workId }));
}
