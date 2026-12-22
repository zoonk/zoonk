import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineBrandAction } from "../approvals/define-brand-action";
import { DASHBOARD_PATHS } from "../sites/dashboard-paths";
import { checkMemberChange } from "./check-member-change";
import { withTeamLocked } from "./lock-team";

export const removeMember = defineBrandAction({
  input: z.strictObject({ memberId: uuidSchema() }),
  async read({ organizationId }, { memberId }) {
    const member = await checkMemberChange({ memberId, organizationId });

    return member.status === "ready"
      ? { details: { email: member.email, name: member.name }, status: "ready" }
      : member;
  },
  returnPath: DASHBOARD_PATHS.team,
  role: "owner",
  run: ({ organizationId }, { memberId }) =>
    withTeamLocked(organizationId, async (tx) => {
      const member = await checkMemberChange({ db: tx, memberId, organizationId });

      if (member.status !== "ready") {
        return member;
      }

      await tx.member.delete({ where: { id: memberId } });
      return { status: "done" };
    }),
});
