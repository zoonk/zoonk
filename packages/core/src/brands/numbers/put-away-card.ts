import "server-only";
import { prisma } from "@zoonk/db";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { brandTeamTag } from "../../cache/tags";
import { getBrandActor } from "../_utils/brand-actor";
import { type HomeCard } from "./home-cards";

/** Takes a card off this person's dashboard, on every device. Their teammates keep theirs. */
export async function putAwayHomeCard({
  card,
  organizationId: company,
}: {
  card: HomeCard;
  organizationId?: string;
}): Promise<{ status: "refused" | "saved" }> {
  const actor = await getBrandActor({ organizationId: company, role: "member" });

  if (actor.status !== "ready") {
    return { status: "refused" };
  }

  const { organizationId, userId } = actor;

  await prisma.member.updateMany({
    data: { homePutAway: { push: card } },
    where: { NOT: { homePutAway: { has: card } }, organizationId, userId },
  });

  revalidateCacheTags([brandTeamTag(organizationId)]);
  return { status: "saved" };
}
