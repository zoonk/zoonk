import { type TransactionClient, eq, foundRow, tables } from "@zoonk/db";
import { type CompanyDb } from "../access/company-db";
import { type TeamsActor } from "../access/teams-actor";
import { giveOut } from "../giving/give-out";

/** Goes to whoever took the version before, as news to read or as the course again. */
export async function startVersion(
  {
    actor: { organizationId, personId, userId },
    db,
    now,
    tx,
  }: { actor: TeamsActor; db: CompanyDb; now: Date; tx: TransactionClient },
  {
    trainingId,
    version,
    ...given
  }: { kind: "news" | "training"; trainingId: string; version: number; words?: string },
): Promise<void> {
  await db
    .update(tables.teamsTrainings)
    .set({ version })
    .where(eq(tables.teamsTrainings.id, trainingId));

  const { id: assignmentId } = foundRow(
    await db
      .insert(tables.teamsAssignments)
      .values({
        ...given,
        forEveryone: true,
        givenById: personId,
        newsVersion: version,
        trainingId,
        whoeverJoins: false,
      })
      .returning(),
  );

  await giveOut(tx, { assignmentId, now, organizationId, userId });
}
