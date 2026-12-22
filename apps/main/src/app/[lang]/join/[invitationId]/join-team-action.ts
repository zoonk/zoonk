"use server";

import { joinTeam } from "@zoonk/core/brands/team/invitations";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { isUuid } from "@zoonk/utils/uuid";

export async function joinTeamAction(
  invitationId: Unchecked<string>,
): Promise<{ returnTo: string } | null> {
  if (!isUuid(invitationId)) {
    return null;
  }

  const joined = await joinTeam(invitationId);
  return joined.status === "joined" ? { returnTo: joined.returnTo } : null;
}
