import "server-only";
import {
  type Filter,
  type TransactionClient,
  asc,
  db,
  eq,
  foundRow,
  matching,
  tables,
} from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { io } from "next/cache";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { brandTeamTag } from "../../cache/tags";
import { getSession } from "../../users/get-session";
import { getBrandActor } from "../_utils/brand-actor";
import { getBrandReader } from "../_utils/brand-reader";
import { getPersonName } from "../_utils/person-name";
import { DASHBOARD_PATHS } from "../sites/dashboard-paths";
import { siteUrl } from "../sites/site-url";
import { withTeamLocked } from "./lock-team";
import { type BrandRole, holdsRole, readBrandRole } from "./roles";

/** An invitation still open to `email`, on a page still up. */
async function findOpenInvitation(
  client: TransactionClient,
  { email, id }: { email: string; id: string },
) {
  await io();

  return client.query.invitations
    .findFirst({
      where: {
        email: email.toLowerCase(),
        expiresAt: { gt: new Date() },
        id,
        organization: {
          brandSite: { claimedAt: { isNotNull: true }, removedAt: { isNull: true } },
        },
        status: "pending",
      },
      with: {
        organization: {
          columns: { logo: true, name: true, slug: true },
          with: { brandSite: { columns: { color: true } } },
        },
        user: { columns: { email: true, name: true } },
      },
    })
    .then((row) => row ?? null);
}

/** Only an address its owner proved can take an invitation sent to it. */
async function getInvited() {
  const session = await getSession();

  if (!session || session.user.isAnonymous) {
    return { status: "unauthorized" } as const;
  }

  const user = await db.query.users.findFirst({ where: { id: session.user.id } });

  return user?.emailVerified && !user.banned && !session.session.impersonatedBy
    ? ({ status: "ready", user } as const)
    : ({ status: "notFound" } as const);
}

/**
 * What an invitation offers the signed-in person. `notFound` covers one that expired, was replaced,
 * or was sent to another address, so opening a link never says whose it was.
 */
export async function getTeamInvitation(
  id: string,
): Promise<
  | { status: "notFound" | "unauthorized" }
  | {
      company: { color: string | null; logo: string | null; name: string };
      email: string;
      inviter: string;
      role: BrandRole;
      status: "ready";
    }
> {
  const invited = await getInvited();

  if (invited.status !== "ready") {
    return invited;
  }

  const { email } = invited.user;
  const invitation = isUuid(id) ? await findOpenInvitation(db, { email, id }) : null;
  const role = readBrandRole(invitation?.role ?? "");

  if (!invitation || !role) {
    return { status: "notFound" };
  }

  const { brandSite, logo, name } = invitation.organization;

  return {
    company: { color: brandSite?.color ?? null, logo, name },
    email,
    inviter: getPersonName(invitation.user),
    role,
    status: "ready",
  };
}

/** Joins the team an invitation offers. Someone already on it keeps the stronger of the two roles. */
export async function joinTeam(
  id: string,
): Promise<{ status: "notFound" | "unauthorized" } | { returnTo: string; status: "joined" }> {
  const invited = await getInvited();

  if (invited.status !== "ready") {
    return invited;
  }

  const { email, id: userId } = invited.user;
  const open = isUuid(id) ? await findOpenInvitation(db, { email, id }) : null;

  if (!open) {
    return { status: "notFound" };
  }

  const { organizationId } = open;

  return withTeamLocked(organizationId, async (tx) => {
    const invitation = await findOpenInvitation(tx, { email, id });
    const role = readBrandRole(invitation?.role ?? "");

    if (!invitation || !role) {
      return { status: "notFound" };
    }

    const organizationUser = { organizationId, userId };
    const member = await tx.query.members.findFirst({ where: organizationUser });
    const held = member && readBrandRole(member.role);

    await tx
      .insert(tables.members)
      .values({ ...organizationUser, role })
      .onConflictDoUpdate({
        set: { role: held && holdsRole(held, role) ? held : role },
        target: [tables.members.organizationId, tables.members.userId],
      });

    foundRow(
      await tx
        .update(tables.invitations)
        .set({ status: "accepted" })
        .where(eq(tables.invitations.id, id))
        .returning({ id: tables.invitations.id }),
    );

    return {
      returnTo: siteUrl({ path: DASHBOARD_PATHS.home, slug: invitation.organization.slug }),
      status: "joined",
    };
  });
}

/**
 * The company's people and who's invited. Anyone on the team sees it; only an owner changes it, so
 * only they get an invitation's id.
 */
export async function getTeam(organizationId?: string) {
  "use cache: private";

  const actor = await getBrandReader(organizationId);

  if (actor.status !== "ready") {
    return actor;
  }

  const where = { organizationId: actor.organizationId } satisfies Filter<"members">;

  const [members, invitations] = await Promise.all([
    db.query.members.findMany({
      orderBy: (row) => [asc(row.createdAt), asc(row.id)],
      where,
      with: { user: { columns: { email: true, image: true, name: true } } },
    }),
    db.query.invitations.findMany({
      columns: { email: true, expiresAt: true, id: true, role: true },
      orderBy: (row) => [asc(row.createdAt), asc(row.id)],
      where: { ...where, expiresAt: { gt: new Date() }, status: "pending" },
    }),
  ]);

  const canChange = holdsRole(actor.role, "owner");

  return {
    canChange,
    invitations: invitations.map(({ email, expiresAt, id, role }) => ({
      email,
      expiresAt,
      id: canChange ? id : null,
      role: readBrandRole(role ?? "") ?? "member",
    })),
    members: members.flatMap(({ id, role, user, userId }) => {
      const held = readBrandRole(role);

      return held
        ? [{ ...user, id, isYou: userId === actor.userId, name: getPersonName(user), role: held }]
        : [];
    }),
    status: "ready" as const,
  };
}

/** Takes back an invitation nobody accepted. It only takes access away, so it needs no passkey. */
export async function cancelInvitation({
  invitationId,
  organizationId,
}: {
  invitationId: string;
  organizationId?: string;
}) {
  const actor = await getBrandActor({ organizationId, role: "owner" });

  if (actor.status !== "ready") {
    return actor;
  }

  const canceled = isUuid(invitationId)
    ? await db
        .delete(tables.invitations)
        .where(
          matching.invitations({
            id: invitationId,
            organizationId: actor.organizationId,
            status: "pending",
          }),
        )
    : null;

  if (!canceled?.rowCount) {
    return { status: "notFound" as const };
  }

  revalidateCacheTags([brandTeamTag(actor.organizationId)]);
  return { status: "canceled" as const };
}
