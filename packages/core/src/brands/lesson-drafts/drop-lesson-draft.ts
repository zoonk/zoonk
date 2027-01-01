import "server-only";
import { db, matching, tables } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { brandTeamTag } from "../../cache/tags";
import { type BrandRefusal, getBrandActor } from "../_utils/brand-actor";
import { type LessonDraft, lessonDraftSchema, listPictureIds } from "./draft-contract";

/** Throws a draft away with its pictures. A lesson that's live stays as it is on the page. `draft` is what it said last, to bring it back. */
export async function dropLessonDraft({
  id,
  organizationId: asked,
}: {
  id: string;
  organizationId?: string;
}): Promise<BrandRefusal | { draft: LessonDraft | null; status: "dropped" }> {
  const actor = await getBrandActor({ organizationId: asked, role: "member" });

  if (actor.status !== "ready") {
    return actor;
  }

  const { organizationId } = actor;

  if (!isUuid(id)) {
    return { draft: null, status: "dropped" };
  }

  const draft = await db.transaction(async (tx) => {
    const [dropped] = await tx
      .delete(tables.brandLessonDrafts)
      .where(matching.brandLessonDrafts({ OR: [{ id }, { lessonId: id }], organizationId }))
      .returning({ draft: tables.brandLessonDrafts.draft });

    if (!dropped) {
      return null;
    }

    const said = lessonDraftSchema.parse(dropped.draft);

    // The daily sweep deletes them, unless whoever dropped it took that back first.
    await tx
      .update(tables.brandAttachments)
      .set({ expiresAt: new Date() })
      .where(
        matching.brandAttachments({
          batchId: { isNull: true },
          id: { in: listPictureIds(said) },
          organizationId,
        }),
      );

    return said;
  });

  revalidateCacheTags([brandTeamTag(organizationId)]);
  return { draft, status: "dropped" };
}
