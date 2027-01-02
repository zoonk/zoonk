import { foundRow, tables } from "@zoonk/db";
import { type Persona, type TeamsWorld } from "./teams-world";

/** A rule to read and sign, which each of them opened and nobody signed. */
export async function leaveUnsigned(
  { db, people }: TeamsWorld,
  personas: readonly Persona[],
): Promise<{ trainingId: string }> {
  const policyHash = "two-people-lift";

  await db
    .insert(tables.teamsTexts)
    .values({ hash: policyHash, kind: "policy", language: "en", words: "Two people lift a sofa." });

  const { id: trainingId } = foundRow(
    await db
      .insert(tables.teamsTrainings)
      .values({ policyHash, state: "ready", title: "How we lift" })
      .returning(),
  );

  const { id: assignmentId } = foundRow(
    await db
      .insert(tables.teamsAssignments)
      .values({ kind: "training", trainingId, whoeverJoins: false })
      .returning(),
  );

  await db
    .insert(tables.teamsWorks)
    .values(
      personas.map((persona) => ({
        assignmentId,
        kind: "training" as const,
        personId: people[persona].id,
        startedOn: new Date("2026-06-01"),
        trainingId,
      })),
    );

  return { trainingId };
}
