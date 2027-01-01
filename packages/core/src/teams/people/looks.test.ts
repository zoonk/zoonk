import { db, eq, inArray, tables } from "@zoonk/db";
import { describe, expect, it } from "vitest";
import { get } from "../_test-utils/ask-teams";
import { type TeamsWorld, makeTeamsWorld } from "../_test-utils/teams-world";
import { listPeople } from "./list-people";
import { pickFace } from "./pick-face";

const PHOTO = "https://files.example/photo.webp";

async function givePhotos({ people }: TeamsWorld): Promise<void> {
  const userIds = Object.values(people).map(({ userId }) => userId);
  await db.update(tables.users).set({ image: PHOTO }).where(inArray(tables.users.id, userIds));
}

async function lookOf(world: TeamsWorld, name: string) {
  const { people } = await get(world, { as: "maya", capability: listPeople, sent: {} });
  return people.find((person) => person.name === name)?.look;
}

describe("how a company sees somebody look", () => {
  it("shows the photo of their account until they pick a face, and never the photo under it", async () => {
    const world = await makeTeamsWorld();
    await givePhotos(world);

    await expect(lookOf(world, "Nina Park")).resolves.toStrictEqual({
      drawnFace: null,
      photo: PHOTO,
    });

    await get(world, { as: "nina", capability: pickFace, sent: { face: "fern" } });

    await expect(lookOf(world, "Nina Park")).resolves.toStrictEqual({
      drawnFace: "fern",
      photo: null,
    });

    await expect(lookOf(world, "Marcus Lee")).resolves.toStrictEqual({
      drawnFace: null,
      photo: PHOTO,
    });
  });

  it("has none of whoever only asked to join, who left or who is of another company", async () => {
    const [world, other] = await Promise.all([makeTeamsWorld(), makeTeamsWorld()]);
    await Promise.all([givePhotos(world), givePhotos(other)]);

    const { former, nina, waiting } = world.people;
    const ids = [former.id, waiting.id, other.people.nina.id, nina.id];
    const look = await world.db.findLooks(ids);

    expect(ids.map((id) => look(id).photo)).toStrictEqual([null, null, null, PHOTO]);

    await db
      .update(tables.teamsPeople)
      .set({ leftOn: new Date("2020-01-02") })
      .where(eq(tables.teamsPeople.id, nina.id));

    const after = await world.db.findLooks([nina.id]);

    expect(after(nina.id).photo).toBeNull();
  });
});
