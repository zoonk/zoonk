import "server-only";
import { prisma } from "@zoonk/db";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { getBrandActor } from "../_utils/brand-actor";
import { LISTED_COURSE } from "../academy/listed-course";
import { isStillOwner, lockTeam } from "../team/lock-team";
import { checkAddress, lockNames, moveAddress } from "./address";
import { readAddressOwner } from "./change-address";
import { checkPickedAddress } from "./check-picked-address";

/**
 * Shows a company's academy to everyone, at the address its owner picked. Until then only its team
 * sees it. `changed` when someone else on the team changed the page meanwhile.
 */
export async function goLive({
  organizationId: company,
  slug,
}: {
  organizationId?: string;
  slug: string;
}) {
  const actor = await getBrandActor({ organizationId: company, role: "owner" });

  if (actor.status !== "ready") {
    return { status: "refused" as const };
  }

  const { organizationId } = actor;
  const owner = await readAddressOwner(actor);

  if (!owner) {
    return { status: "refused" as const };
  }

  const picked = await checkPickedAddress({ owner, slug });

  if (picked !== "available") {
    return { status: picked };
  }

  const result = await prisma.$transaction(async (tx) => {
    await lockNames(tx);
    await lockTeam(tx, organizationId);

    if (!(await isStillOwner(tx, actor))) {
      return { status: "refused" as const };
    }

    // Someone may have taken it since they picked it.
    const address = await checkAddress({ owner, slug, tx });

    if (address !== "available") {
      return { status: address === "unchecked" ? ("changed" as const) : address };
    }

    // Nobody opens an empty academy.
    const courses = await tx.academyCourse.count({
      where: { AND: [LISTED_COURSE, { course: { organizationId } }] },
    });

    if (courses === 0) {
      return { status: "changed" as const };
    }

    const { count } = await tx.brandSite.updateMany({
      data: { state: "ready" },
      where: { claimedAt: { not: null }, organizationId, removedAt: null, state: "draft" },
    });

    return count > 0
      ? { status: "live" as const, tags: await moveAddress({ organizationId, slug, tx }) }
      : { status: "changed" as const };
  });

  if (result.status !== "live") {
    return result;
  }

  revalidateCourseContent(result.tags);
  return { slug, status: result.status };
}
