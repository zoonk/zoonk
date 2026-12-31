import { db, inArray, matching, tables } from "@zoonk/db";
import { PERSONAS, type Persona, type TeamsWorld } from "../teams-world";

/**
 * A photo on everybody's account, and a drawn face for whoever picked one in its place. Some reads show one person
 * alone, so between the full company and the others each has to have somebody of both.
 */
async function fillLooks(
  { db: client, people }: TeamsWorld,
  { drawn }: { drawn: readonly Persona[] },
): Promise<void> {
  await Promise.all([
    client
      .update(tables.teamsPeople)
      .set({ drawnFace: "maple" })
      .where(matching.teamsPeople({ id: { in: drawn.map((persona) => people[persona].id) } })),
    db
      .update(tables.users)
      .set({ image: "https://photos.example/face.webp" })
      .where(
        inArray(
          tables.users.id,
          Object.values(people).map(({ userId }) => userId),
        ),
      ),
  ]);
}

/** Of the full company, where most show their photo. */
export async function fillFaces(world: TeamsWorld): Promise<void> {
  await fillLooks(world, { drawn: ["elena"] });
}

/** Of a company one read has to itself, where everybody but its owner picked a face. */
export async function drawFaces(world: TeamsWorld): Promise<void> {
  await fillLooks(world, { drawn: PERSONAS.filter((persona) => persona !== "victor") });
}
