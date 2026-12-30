import "server-only";
import { db, matching, tables } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { brandTeamTag } from "../../cache/tags";
import { type BrandRefusal, getBrandActor } from "../_utils/brand-actor";
import { lessonDraftSchema, listPictureIds } from "./draft-contract";

/** Throws a draft away with its pictures. A lesson that's live stays as it is on the page. */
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
    await db.transaction(async (tx) => {
      const dropped = await tx
        .delete(tables.brandLessonDrafts)
        .where(matching.brandLessonDrafts({ OR: [{ id }, { lessonId: id }], organizationId }))
        .returning({ draft: tables.brandLessonDrafts.draft });

      const ids = dropped.flatMap(({ draft }) => listPictureIds(lessonDraftSchema.parse(draft)));

      // The daily sweep deletes them, unless whoever dropped it took that back first.
      await tx
        .update(tables.brandAttachments)
        .set({ expiresAt: new Date() })
        .where(
          matching.brandAttachments({ batchId: { isNull: true }, id: { in: ids }, organizationId }),
        );
    });

    revalidateCacheTags([brandTeamTag(organizationId)]);
  }

  return { status: "dropped" };
}
