import "server-only";
import { type TransactionClient, eq, foundRow, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type BrandActor } from "../_utils/brand-actor";
import { defineApprovedAction, defineBrandAction } from "../approvals/define-brand-action";
import { DASHBOARD_PATHS } from "../sites/dashboard-paths";
import { checkMemberChange } from "./check-member-change";
import { changeTeam, withdrawInvitationsFrom } from "./lock-team";
import { type BrandRole, brandRoleSchema, holdsRole } from "./roles";

type RoleChange = { direction: "lower" | "raise"; memberId: string; role: BrandRole };

/** `gone` when their role changed meanwhile and this would move them the other way, or nowhere. */
async function check({
  direction,
  role,
  ...change
}: RoleChange & { db?: TransactionClient; organizationId: string }) {
  const member = await checkMemberChange(change);

  if (member.status !== "ready") {
    return member;
  }

  const isRaise = !holdsRole(member.role, role);

  return member.role !== role && isRaise === (direction === "raise")
    ? member
    : ({ problem: "gone", status: "refused" } as const);
}

function giveRole(actor: BrandActor, change: RoleChange) {
  return changeTeam(actor, async (tx) => {
    const { organizationId } = actor;
    const { memberId, role } = change;
    const member = await check({ ...change, db: tx, organizationId });

    if (member.status !== "ready") {
      return member;
    }

    foundRow(
      await tx
        .update(tables.members)
        .set({ role })
        .where(eq(tables.members.id, memberId))
        .returning({ id: tables.members.id }),
    );

    if (member.role === "owner") {
      await withdrawInvitationsFrom({ organizationId, tx, userId: member.userId });
    }

    return { status: "done" } as const;
  });
}

/** Only takes power away. Giving more takes a passkey (`makeAdmin`, `makeOwner`). */
export const lowerMemberRole = defineBrandAction({
  input: z.strictObject({ memberId: uuidSchema(), role: brandRoleSchema.exclude(["owner"]) }),
  role: "owner",
  run: (actor, input) => giveRole(actor, { ...input, direction: "lower" }),
});

function raiseTo(role: Exclude<BrandRole, "member">) {
  return defineApprovedAction({
    input: z.strictObject({ memberId: uuidSchema() }),
    passkey: "always",
    async read({ organizationId }, { memberId }) {
      const member = await check({ direction: "raise", memberId, organizationId, role });

      return member.status === "ready"
        ? { details: { email: member.email, name: member.name }, status: "ready" }
        : member;
    },
    returnPath: DASHBOARD_PATHS.team,
    role: "owner",
    run: (actor, { memberId }) => giveRole(actor, { direction: "raise", memberId, role }),
  });
}

export const makeAdmin = raiseTo("admin");
export const makeOwner = raiseTo("owner");
