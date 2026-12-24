import { found } from "@zoonk/db";
import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineBrandAction } from "../approvals/define-brand-action";
import { endConnections } from "../connections/_utils/end-connections";
import { endTeamStudy } from "./_utils/end-team-study";
import { checkMemberChange } from "./check-member-change";
import { changeTeam, withdrawInvitationsFrom } from "./lock-team";

export const removeMember = defineBrandAction({
  input: z.strictObject({ memberId: uuidSchema() }),
  role: "owner",
  run: (actor, { memberId }) =>
    changeTeam(actor, async (tx) => {
      const { organizationId } = actor;
      const member = await checkMemberChange({ db: tx, memberId, organizationId });

      if (member.status !== "ready") {
        return member;
      }

      await found(tx.orm.public.Member.where({ id: memberId }).deleteAll());
      await endTeamStudy(tx, { organizationId, userIds: [member.userId] });
      await endConnections(tx, { organizationId, userId: member.userId });
      await withdrawInvitationsFrom({ organizationId, tx, userId: member.userId });
      return { status: "done" };
    }),
});
