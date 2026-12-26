import { tables } from "@zoonk/db";
import { describe, expect, it } from "vitest";
import { get } from "../_test-utils/ask-teams";
import { type Persona, type TeamsWorld, makeTeamsWorld } from "../_test-utils/teams-world";
import { listPeople } from "../people/list-people";
import { seePerson } from "./see-person";
import { seeWritten } from "./see-written";
import { writeToPeople } from "./write-to-people";

const LONG_AGO = new Date("2026-03-02T12:00:00Z");

async function countFor(world: TeamsWorld, as: Persona, who: Persona) {
  const personId = world.people[who].id;

  const [{ people }, { works }] = await Promise.all([
    get(world, { as, capability: listPeople }),
    get(world, { as, capability: seePerson, sent: { personId } }),
  ]);

  return {
    listed: people.find(({ id }) => id === personId)?.toGo,
    onTheirPage: works.filter(({ doneOn }) => !doneOn).length,
  };
}

describe("whoever leads somebody", () => {
  it("reads one number of what they have left, and a colleague's part of their month isn't in it", async () => {
    const world = await makeTeamsWorld();
    const { listed, onTheirPage } = await countFor(world, "leo", "noah");

    expect(listed).toBeGreaterThan(0);
    expect(listed).toBe(onTheirPage);
  });

  it("sees that they wrote and when, until another message would leave", async () => {
    const world = await makeTeamsWorld();
    const { nina } = world.people;
    const about = { id: world.refunds.trainingId, kind: "training" as const };
    const words = "You still have it.";

    const see = (as: Persona) => get(world, { as, capability: seeWritten, sent: about });

    await expect(see("leo")).resolves.toStrictEqual([]);

    await get(world, {
      as: "leo",
      capability: writeToPeople,
      sent: { about, personIds: [nina.id], words },
    });

    await expect(see("leo")).resolves.toMatchObject([{ isSent: true, personId: nina.id, words }]);

    // Somebody else who leads her wrote nothing.
    await expect(see("maya")).resolves.toStrictEqual([]);

    await world.db.update(tables.teamsMessages).set({ createdAt: LONG_AGO, day: LONG_AGO });

    await expect(see("leo")).resolves.toMatchObject([
      { isSent: false, on: new Date("2026-03-02") },
    ]);
  });
});
