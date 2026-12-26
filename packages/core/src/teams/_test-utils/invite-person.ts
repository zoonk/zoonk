import { randomUUID } from "node:crypto";
import { type TeamsPerson, foundRow, tables } from "@zoonk/db";
import { digestToken, newToken } from "../joining/tokens";
import { type TeamsWorld } from "./teams-world";

/** Somebody the company named, with an invitation that was sent and nobody used. */
export async function invitePerson(world: TeamsWorld, attrs: Partial<TeamsPerson> = {}) {
  const token = newToken();

  const person = foundRow(
    await world.db
      .insert(tables.teamsPeople)
      .values({
        approvedAt: new Date(),
        email: `noah-${randomUUID()}@finch.example`,
        inviteDigest: digestToken(token),
        inviteEndsAt: new Date("2099-01-01"),
        name: "Noah Fischer",
        ...attrs,
      })
      .returning(),
  );

  return { person, token };
}
