import "server-only";
import { type TeamsPerson, eq, tables } from "@zoonk/db";
import { type Changes, type Reads } from "../../access/open-door";
import { readToday } from "./read-today";

/** The one way somebody gets another role, with the day they got it: who has run a company the longest is next to own it. */
export async function giveRole(
  db: Changes<"teamsPeople"> & Reads<"teamsCompanies">,
  { now, personId, role }: { now: Date; personId: string; role: TeamsPerson["role"] },
): Promise<void> {
  const { today } = await readToday(db, now);

  await db
    .update(tables.teamsPeople)
    .set({ role, roleSince: today })
    .where(eq(tables.teamsPeople.id, personId));
}
