import { eq, tables } from "@zoonk/db";
import { describe, expect, it } from "vitest";
import { get } from "../_test-utils/ask-teams";
import { makeTeamsWorld } from "../_test-utils/teams-world";
import { seePlace } from "../leaving/change-last-day";
import { findInviter } from "./_utils/find-inviter";

describe("who an invitation is from", () => {
  it("is whoever added the list they came with, and nobody when we can't tell", async () => {
    const { addedListId, db, people } = await makeTeamsWorld();

    const ask = () => findInviter(db, { about: "", invitedId: people.nina.id });

    // Maya runs it and Victor owns it, and either could have.
    await expect(ask()).resolves.toBeNull();

    await db
      .update(tables.teamsPeople)
      .set({ importId: addedListId })
      .where(eq(tables.teamsPeople.id, people.nina.id));

    await db
      .insert(tables.teamsHistories)
      .values({
        aboutId: addedListId,
        by: "person",
        personId: people.victor.id,
        what: "applyPeopleList",
      });

    await expect(ask()).resolves.toBe("Victor Hale");
  });
});

describe("somebody's page", () => {
  it("says what they may do there", async () => {
    const world = await makeTeamsWorld();

    const roleOf = async (persona: "leo" | "maya" | "nina") => {
      const sent = { personId: world.people[persona].id };
      return (await get(world, { capability: seePlace, sent })).role;
    };

    await expect(
      Promise.all([roleOf("leo"), roleOf("maya"), roleOf("nina")]),
    ).resolves.toStrictEqual(["leads", "runs", "learns"]);
  });
});
