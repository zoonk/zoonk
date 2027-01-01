import { foundRow, tables } from "@zoonk/db";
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
