import "server-only";
import { BRANDS_CLI_CLIENT_ID } from "@zoonk/auth/brand-access-contract";
import { prisma } from "@zoonk/db";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { brandTeamTag } from "../../cache/tags";
import { type BrandRefusal, getBrandActor } from "../_utils/brand-actor";
import { endConnections } from "./_utils/end-connections";

/**
 * Disconnects one person's tool from the company at once. An admin can end anyone's; a command line
 * is only its own person's to end, since it works for their other companies too.
 */
export async function endBrandConnection({
  clientId,
  organizationId,
  userId,
}: {
  clientId: string;
  organizationId?: string;
  userId: string;
}): Promise<BrandRefusal | { status: "ended" }> {
  const actor = await getBrandActor({ organizationId, role: "member" });

  if (actor.status !== "ready") {
    return actor;
  }

  const isOwn = userId === actor.userId;
  const isCli = clientId === BRANDS_CLI_CLIENT_ID;

  if (!isOwn && (isCli || actor.role === "member")) {
    return { status: "forbidden" };
  }

  if (isCli) {
    const where = { clientId, userId };

    await prisma.transaction(async (tx) => {
      await tx.orm.public.OauthAccessToken.where(where).deleteAndCount();
      await tx.orm.public.OauthRefreshToken.where(where).deleteAndCount();
    });
  } else {
    await prisma.transaction((tx) =>
      endConnections(tx, { clientId, organizationId: actor.organizationId, userId }),
    );
  }

  revalidateCacheTags([brandTeamTag(actor.organizationId)]);
  return { status: "ended" };
}
