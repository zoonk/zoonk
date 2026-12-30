import "server-only";
import { db, matching, tables } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { brandTeamTag } from "../../cache/tags";
import { type BrandRefusal, getBrandActor } from "../_utils/brand-actor";

/** Throws a draft away. A lesson that's live stays as it is on the page. */
export async function dropLessonDraft({
  id,
  organizationId: asked,
}: {
  id: string;
  organizationId?: string;
}): Promise<BrandRefusal | { status: "dropped" }> {
  const actor = await getBrandActor({ organizationId: asked, role: "member" });

  if (actor.status !== "ready") {
    return actor;
  }

  const { organizationId } = actor;

  if (isUuid(id)) {
    await db
      .delete(tables.brandLessonDrafts)
      .where(matching.brandLessonDrafts({ OR: [{ id }, { lessonId: id }], organizationId }));

    revalidateCacheTags([brandTeamTag(organizationId)]);
  }

  return { status: "dropped" };
}
