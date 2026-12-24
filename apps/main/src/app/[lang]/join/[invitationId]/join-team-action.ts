"use server";

import { joinTeam } from "@zoonk/core/brands/team/invitations";
import { leaveFromAction } from "@zoonk/learner-web/lib/leave-from-action";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { isUuid } from "@zoonk/utils/uuid";

/** Opens the company's dashboard once they're on the team; false when they couldn't join. */
export async function joinTeamAction(invitationId: Unchecked<string>): Promise<false> {
  if (!isUuid(invitationId)) {
    return false;
  }

  const joined = await joinTeam(invitationId);
  return joined.status === "joined" ? leaveFromAction(joined.returnTo) : false;
}
