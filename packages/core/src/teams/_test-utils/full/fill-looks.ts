import { db, matching, tables } from "@zoonk/db";
import { type Persona, type TeamsWorld } from "../teams-world";

const PHOTO = "https://files.example/photo.webp";

/** Everybody's account has a photo. */
export async function fillPhotos({ people }: TeamsWorld): Promise<void> {
  await db
    .update(tables.users)
    .set({ image: PHOTO })
    .where(matching.users({ id: { in: Object.values(people).map(({ userId }) => userId) } }));
}

/** These picked a face in its place, so a read shows no photo of them. */
export async function pickFaces(
  { db: client, people }: TeamsWorld,
  personas: readonly Persona[],
): Promise<void> {
  await client
    .update(tables.teamsPeople)
    .set({ drawnFace: "fern" })
    .where(matching.teamsPeople({ id: { in: personas.map((persona) => people[persona].id) } }));
}
