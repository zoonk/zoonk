import "server-only";
import { db, eq, sql, tables } from "@zoonk/db";
import { revalidateCacheTags } from "../../../cache/revalidate-cache-tags";
import { brandTeamTag } from "../../../cache/tags";
import { type LessonDraft, lessonDraftSchema } from "../../lesson-drafts/draft-contract";
import { findAsk } from "./draft-ask-row";

/**
 * Makes the draft and ends its ask, once however often it's asked. Null when the ask was given up
 * meanwhile. The work was admitted already, so it's kept even if the page filled up since.
 */
export async function saveAskedDraft({
  askId,
  draft,
}: {
  askId: string;
  draft: LessonDraft;
}): Promise<string | null> {
  const written = lessonDraftSchema.parse(draft);

  const saved = await db.transaction(async (tx) => {
    await tx.execute(sql`SELECT id FROM brand_draft_asks WHERE id = ${askId}::uuid FOR UPDATE`);
    const ask = await findAsk({ id: askId }, tx);

    if (!ask || ask.state === "failed" || ask.state === "ready") {
      return { draftId: ask?.draftId ?? null, organizationId: null };
    }

    const { organizationId } = ask;
    const draftId = crypto.randomUUID();

    await tx
      .insert(tables.brandLessonDrafts)
      .values({ draft: written, id: draftId, organizationId });

    await tx
      .update(tables.brandDraftAsks)
      .set({ draftId, state: "ready", steps: null })
      .where(eq(tables.brandDraftAsks.id, askId));

    return { draftId, organizationId };
  });

  if (saved.organizationId) {
    revalidateCacheTags([brandTeamTag(saved.organizationId)]);
  }

  return saved.draftId;
}
