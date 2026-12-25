import "server-only";
import { db, matching, tables } from "@zoonk/db";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { COMPANY_WRITER } from "../../library/courses/whole-course";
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

  const result = await db.transaction(async (tx) => {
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
    const courses = await tx.$count(
      tables.academyCourses,
      matching.academyCourses({ AND: [LISTED_COURSE, { course: { organizationId } }] }),
    );

    if (courses === 0) {
      return { status: "changed" as const };
    }

    const count =
      (
        await tx
          .update(tables.brandSites)
          .set({ state: "ready" })
          .where(
            matching.brandSites({
              claimedAt: { isNotNull: true },
              organizationId,
              removedAt: { isNull: true },
              state: "draft",
            }),
          )
      ).rowCount ?? 0;

    if (count === 0) {
      return { status: "changed" as const };
    }

    // What the company wrote meanwhile joins zoonk.com's catalog with its page.
    await tx
      .update(tables.courses)
      .set({ isPublished: true })
      .where(
        matching.courses({
          archivedAt: { isNull: true },
          model: COMPANY_WRITER,
          organizationId,
          visibility: "public",
        }),
      );

    return { status: "live" as const, tags: await moveAddress({ organizationId, slug, tx }) };
  });

  if (result.status !== "live") {
    return result;
  }

  revalidateCourseContent(result.tags);
  return { slug, status: result.status };
}
