"use server";

import { joinTeam } from "@zoonk/core/brands/team/invitations";

export async function joinTeamAction(invitationId: string): Promise<{ returnTo: string } | null> {
  const joined = await joinTeam(invitationId);
  return joined.status === "joined" ? { returnTo: joined.returnTo } : null;
}
