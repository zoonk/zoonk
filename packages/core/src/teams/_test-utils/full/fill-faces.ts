import { db, eq, inArray, tables } from "@zoonk/db";
import { type TeamsWorld } from "../teams-world";

/** Some picked a drawn face, and the others show their account's photo. */
export async function fillFaces({ db: client, people }: TeamsWorld): Promise<void> {
  const seated = Object.values(people);

  await Promise.all([
    client
      .update(tables.teamsPeople)
      .set({ drawnFace: "maple" })
      .where(eq(tables.teamsPeople.id, people.elena.id)),
    db
      .update(tables.users)
      .set({ image: "https://photos.example/face.webp" })
      .where(
        inArray(
          tables.users.id,
          seated.map(({ userId }) => userId),
        ),
      ),
  ]);
}
