import { tables } from "@zoonk/db";
import { matching } from "../../teams/access/matching";
import { type OwnDb } from "../../teams/access/own-db";
import { type TeamsActor } from "../../teams/access/teams-actor";

/** A practice begun on one device can go on, or end by itself, after another. */
export async function keepSignIn(
  { actor: { signedInWith }, db }: { actor: Pick<TeamsActor, "signedInWith">; db: OwnDb },
  runId: string,
): Promise<void> {
  await db
    .update(tables.practiceRuns)
    .set({ signedInWith })
    .where(matching.practiceRuns({ id: runId }));
}
