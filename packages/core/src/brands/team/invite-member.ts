import "server-only";
import { sendTeamInvitation } from "@zoonk/auth/team-invitation-email";
import { type TransactionClient, db, foundRow, matching, tables } from "@zoonk/db";
import { MS_PER_WEEK } from "@zoonk/utils/date";
import { MAIN_URL } from "@zoonk/utils/url";
import { z } from "zod";
import { type BrandActor } from "../_utils/brand-actor";
import { getPersonName } from "../_utils/person-name";
import { defineApprovedAction, defineBrandAction } from "../approvals/define-brand-action";
import { DASHBOARD_PATHS } from "../sites/dashboard-paths";
import { changeTeam } from "./lock-team";
import { type BrandRole } from "./roles";

const inputSchema = z.strictObject({ email: z.string().trim().toLowerCase().pipe(z.email()) });

async function isMember({
  db: client = db,
  email,
  organizationId,
}: {
  db?: TransactionClient;
  email: string;
  organizationId: string;
}) {
  const member = await client.query.members.findFirst({
    columns: { id: true },
    where: { organizationId, user: { email } },
  });

  return member !== undefined;
}

/** Inviting an address again replaces its earlier invitation, so only the newest email works. */
async function invite(actor: BrandActor, { email, role }: { email: string; role: BrandRole }) {
  const { organizationId, userId } = actor;

  const invited = await changeTeam(actor, async (tx) => {
    if (await isMember({ db: tx, email, organizationId })) {
      return { problem: "alreadyMember", status: "refused" } as const;
    }

    await tx
      .delete(tables.invitations)
      .where(matching.invitations({ email, organizationId, status: "pending" }));

    const { id } = foundRow(
      await tx
        .insert(tables.invitations)
        .values({
          email,
          expiresAt: new Date(Date.now() + MS_PER_WEEK),
          inviterId: userId,
          organizationId,
          role,
        })
        .returning({ id: tables.invitations.id }),
    );

    const invitation = foundRow(
      await tx.query.invitations.findFirst({
        columns: { id: true },
        where: { id },
        with: {
          organization: { columns: { name: true } },
          user: { columns: { email: true, name: true } },
        },
      }),
    );

    return { invitation, status: "invited" } as const;
  });

  if (invited.status === "refused") {
    return invited;
  }

  const { id, organization, user } = invited.invitation;

  await sendTeamInvitation({
    company: organization.name,
    email,
    inviter: getPersonName(user),
    url: new URL(`/join/${id}`, MAIN_URL).toString(),
  });

  return { status: "done" } as const;
}

export const inviteMember = defineBrandAction({
  input: inputSchema,
  role: "owner",
  run: (actor, { email }) => invite(actor, { email, role: "member" }),
});

/** An admin or an owner can do what waits for a passkey, so inviting one waits too. */
function inviteAs(role: Exclude<BrandRole, "member">) {
  return defineApprovedAction({
    input: inputSchema,
    passkey: "always",
    async read({ organizationId }, { email }) {
      return (await isMember({ email, organizationId }))
        ? { problem: "alreadyMember", status: "refused" }
        : { details: { email }, status: "ready" };
    },
    returnPath: DASHBOARD_PATHS.team,
    role: "owner",
    run: (actor, { email }) => invite(actor, { email, role }),
  });
}

export const inviteAdmin = inviteAs("admin");
export const inviteOwner = inviteAs("owner");
