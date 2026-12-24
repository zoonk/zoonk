import "server-only";
import { type TransactionClient, found } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type BrandActor } from "../_utils/brand-actor";
import { defineApprovedAction, defineBrandAction } from "../approvals/define-brand-action";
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

function giveRole(actor: BrandActor, { memberId, role }: { memberId: string; role: BrandRole }) {
  return changeTeam(actor, async (tx) => {
    const { organizationId } = actor;
    const member = await check({ db: tx, memberId, organizationId, role });

    if (member.status !== "ready") {
      return member;
    }

    await found(tx.orm.public.Member.where({ id: memberId }).updateAll({ role }));

    if (member.role === "owner") {
      await withdrawInvitationsFrom({ organizationId, tx, userId: member.userId });
    }

    return { status: "done" } as const;
  });
}

/** Any role but the owner's, which takes a passkey (`makeOwner`). */
export const changeMemberRole = defineBrandAction({
  input: z.strictObject({ memberId: uuidSchema(), role: brandRoleSchema.exclude(["owner"]) }),
  role: "owner",
  run: giveRole,
});

export const makeOwner = defineApprovedAction({
  input: z.strictObject({ memberId: uuidSchema() }),
  passkey: "always",
  async read({ organizationId }, { memberId }) {
    const member = await check({ memberId, organizationId, role: "owner" });

    return member.status === "ready"
      ? { details: { email: member.email, name: member.name }, status: "ready" }
      : member;
  },
  returnPath: DASHBOARD_PATHS.team,
  role: "owner",
  run: (actor, { memberId }) => giveRole(actor, { memberId, role: "owner" }),
});
