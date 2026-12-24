import "server-only";
import { type TransactionClient, found } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineBrandAction } from "../approvals/define-brand-action";
import { DASHBOARD_PATHS } from "../sites/dashboard-paths";
import { checkMemberChange } from "./check-member-change";
import { changeTeam, withdrawInvitationsFrom } from "./lock-team";
import { type BrandRole, brandRoleSchema } from "./roles";

async function check({
  role,
  ...change
}: {
  db?: TransactionClient;
  memberId: string;
  organizationId: string;
  role: BrandRole;
}) {
  const member = await checkMemberChange(change);

  return member.status === "ready" && member.role === role
    ? ({ problem: "gone", status: "refused" } as const)
    : member;
}

export const changeMemberRole = defineBrandAction({
  input: z.strictObject({ memberId: uuidSchema(), role: brandRoleSchema }),
  async read({ organizationId }, input) {
    const member = await check({ ...input, organizationId });

    return member.status === "ready"
      ? { details: { email: member.email, name: member.name, role: input.role }, status: "ready" }
      : member;
  },
  returnPath: DASHBOARD_PATHS.team,
  role: "owner",
  run: (actor, { memberId, role }) =>
    changeTeam(actor, async (tx) => {
      const { organizationId } = actor;
      const member = await check({ db: tx, memberId, organizationId, role });

      if (member.status !== "ready") {
        return member;
      }

      await found(tx.orm.public.Member.where({ id: memberId }).updateAll({ role }));

      if (member.role === "owner") {
        await withdrawInvitationsFrom({ organizationId, tx, userId: member.userId });
      }

      return { status: "done" };
    }),
});
