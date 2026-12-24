import { BRANDS_CLI_CLIENT_ID } from "@zoonk/auth/brand-access-contract";
import { prisma } from "@zoonk/db";
import { type BrandActor } from "../../_utils/brand-actor";
import { holdsRole } from "../../team/roles";
import { HOME_CARDS, type HomeCard } from "../home-cards";

/** A teammate can't do these, so they never see them. */
const ADMIN_CARDS = new Set<HomeCard>(["jobs", "team"]);

/** What the company already does, from what's there: nobody has to tick anything off. */
async function listDone(organizationId: string): Promise<Set<HomeCard>> {
  const [tools, lessonChanges, members, invitations, jobs] = await Promise.all([
    prisma.oauthRefreshToken.count({
      where: {
        OR: [
          { referenceId: organizationId },
          { clientId: BRANDS_CLI_CLIENT_ID, user: { members: { some: { organizationId } } } },
        ],
        expiresAt: { gt: new Date() },
        revoked: null,
      },
    }),
    prisma.contentFix.count({
      where: { organizationId, status: "applied", unit: { in: ["chapter", "course", "lesson"] } },
    }),
    prisma.member.count({ where: { organizationId } }),
    prisma.invitation.count({ where: { organizationId, status: "pending" } }),
    prisma.brandSite.count({ where: { jobsUrl: { not: null }, organizationId } }),
  ]);

  const done: Record<Exclude<HomeCard, "problems">, boolean> = {
    ai: tools > 0,
    jobs: jobs > 0,
    lessons: lessonChanges > 0,
    team: members > 1 || invitations > 0,
  };

  return new Set(HOME_CARDS.filter((card) => card !== "problems" && done[card]));
}

/** What this person could still do with the company's academy, without what they put away. */
export async function listHomeCards({
  organizationId,
  role,
  userId,
}: Pick<BrandActor, "organizationId" | "role" | "userId">): Promise<HomeCard[]> {
  const [done, member] = await Promise.all([
    listDone(organizationId),
    prisma.member.findUniqueOrThrow({ where: { organizationUser: { organizationId, userId } } }),
  ]);

  return HOME_CARDS.filter(
    (card) =>
      !done.has(card) &&
      !member.homePutAway.includes(card) &&
      (!ADMIN_CARDS.has(card) || holdsRole(role, "admin")),
  );
}
