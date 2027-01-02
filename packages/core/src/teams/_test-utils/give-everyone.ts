import { db as database, foundRow, tables } from "@zoonk/db";
import { giveMissing } from "../work/give-missing";
import { type TeamsWorld } from "./teams-world";

/** A course given to the whole company, with nobody's work on it yet. */
export async function giveEveryone({ db }: Pick<TeamsWorld, "db">, trainingId: string) {
  return foundRow(
    await db
      .insert(tables.teamsAssignments)
      .values({ forEveryone: true, kind: "training", trainingId })
      .returning(),
  );
}

/** The same, and what one of them has of it. */
export async function giveEveryoneFor(
  world: TeamsWorld,
  { personId, trainingId }: { personId: string; trainingId: string },
) {
  const { db, organizationId } = world;
  await giveEveryone(world, trainingId);

  await database.transaction((tx) =>
    giveMissing(tx, { now: new Date(), organizationId, personIds: [personId] }),
  );

  return foundRow(await db.query.teamsWorks.findFirst({ where: { personId, trainingId } }));
}
