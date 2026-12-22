import "server-only";
import { sendTeamInvitation } from "@zoonk/auth/team-invitation-email";
import { type TransactionClient, prisma } from "@zoonk/db";
import { MS_PER_WEEK } from "@zoonk/utils/date";
import { MAIN_URL } from "@zoonk/utils/url";
import { z } from "zod";
import { defineBrandAction } from "../approvals/define-brand-action";
import { DASHBOARD_PATHS } from "../sites/dashboard-paths";
import { withTeamLocked } from "./lock-team";
import { brandRoleSchema } from "./roles";

async function isMember({
  db = prisma,
  email,
  organizationId,
}: {
  db?: TransactionClient;
  email: string;
  organizationId: string;
}) {
  const member = await db.member.findFirst({
    select: { id: true },
    where: { organizationId, user: { email } },
  });

  return member !== null;
}

/** Inviting an address again replaces its earlier invitation, so only the newest email works. */
export const inviteMember = defineBrandAction({
  input: z.strictObject({
    email: z.string().trim().toLowerCase().pipe(z.email()),
    role: brandRoleSchema,
  }),
  async read({ organizationId }, { email, role }) {
    return (await isMember({ email, organizationId }))
      ? { problem: "alreadyMember", status: "refused" }
      : { details: { email, role }, status: "ready" };
  },
  returnPath: DASHBOARD_PATHS.team,
  role: "owner",
  async run({ organizationId, userId }, { email, role }) {
    const invited = await withTeamLocked(organizationId, async (tx) => {
      if (await isMember({ db: tx, email, organizationId })) {
        return null;
      }

      await tx.invitation.deleteMany({ where: { email, organizationId, status: "pending" } });

      return tx.invitation.create({
        data: {
          email,
          expiresAt: new Date(Date.now() + MS_PER_WEEK),
          inviterId: userId,
          organizationId,
          role,
        },
        include: { organization: { select: { name: true } }, user: { select: { name: true } } },
      });
    });

    if (!invited) {
      return { problem: "alreadyMember", status: "refused" };
    }

    await sendTeamInvitation({
      company: invited.organization.name,
      email,
      inviter: invited.user.name,
      url: new URL(`/join/${invited.id}`, MAIN_URL).toString(),
    });

    return { status: "done" };
  },
});
