import "server-only";
import { sendTeamInvitation } from "@zoonk/auth/team-invitation-email";
import { type TransactionClient, and, prisma, related } from "@zoonk/db";
import { MS_PER_WEEK } from "@zoonk/utils/date";
import { MAIN_URL } from "@zoonk/utils/url";
import { z } from "zod";
import { getPersonName } from "../_utils/person-name";
import { defineBrandAction } from "../approvals/define-brand-action";
import { DASHBOARD_PATHS } from "../sites/dashboard-paths";
import { changeTeam } from "./lock-team";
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
  const member = await db.orm.public.Member.where((row) =>
    and(
      row.organizationId.eq(organizationId),
      row.user.some((user) => user.email.eq(email)),
    ),
  )
    .select("id")
    .first();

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
  async run(actor, { email, role }) {
    const { organizationId, userId } = actor;

    const invited = await changeTeam(actor, async (tx) => {
      if (await isMember({ db: tx, email, organizationId })) {
        return { problem: "alreadyMember", status: "refused" } as const;
      }

      await tx.orm.public.Invitation.where({
        email,
        organizationId,
        status: "pending",
      }).deleteAndCount();

      const invitation = await tx.orm.public.Invitation.include("organization", (organizationRow) =>
        organizationRow.select("name"),
      )
        .include("user", (userRow) => userRow.select("email", "name"))
        .create({
          email,
          expiresAt: new Date(Date.now() + MS_PER_WEEK),
          inviterId: userId,
          organizationId,
          role,
        });

      return { invitation, status: "invited" } as const;
    });

    if (invited.status === "refused") {
      return invited;
    }

    const { id, organization, user } = invited.invitation;

    await sendTeamInvitation({
      company: related(organization).name,
      email,
      inviter: getPersonName(related(user)),
      url: new URL(`/join/${id}`, MAIN_URL).toString(),
    });

    return { status: "done" };
  },
});
