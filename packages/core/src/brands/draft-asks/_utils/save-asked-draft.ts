import "server-only";
import { db, eq, sql, tables } from "@zoonk/db";
import { revalidateCacheTags } from "../../../cache/revalidate-cache-tags";
import { brandTeamTag } from "../../../cache/tags";
import { type LessonDraft, lessonDraftSchema } from "../../lesson-drafts/draft-contract";
import { type LessonNote, draftReportSchema } from "../contract";
import { findAsk } from "./draft-ask-row";

/**
 * Makes the draft and ends its ask, once however often it's asked. False when the ask was given up
 * meanwhile. The work was admitted already, so it's kept even if the page filled up since.
 */
export async function saveAskedDraft({
  askId,
  draft,
  leftOut = [],
}: {
  askId: string;
  draft: LessonDraft;
  /** What the lesson leaves out of its material, for its team to read. */
  leftOut?: LessonNote[];
}): Promise<boolean> {
  const written = lessonDraftSchema.parse(draft);

  const saved = await db.transaction(async (tx) => {
    await tx.execute(sql`SELECT id FROM brand_draft_asks WHERE id = ${askId}::uuid FOR UPDATE`);
    const ask = await findAsk({ id: askId }, tx);

    if (!ask || ask.state === "failed" || ask.state === "ready") {
      return { isReady: ask?.state === "ready", organizationId: null };
    }

    const { kind, lessonId, organizationId } = ask;

    // Its team can name a course's lesson again while our AI writes it.
    const lesson =
      kind === "lesson" && lessonId
        ? await tx.query.lessons.findFirst({ columns: { title: true }, where: { id: lessonId } })
        : null;

    // Someone who started the same lesson by hand meanwhile keeps theirs.
    await tx
      .insert(tables.brandLessonDrafts)
      .values({ draft: { ...written, ...lesson }, id: askId, lessonId, organizationId })
      .onConflictDoNothing();

    await tx
      .update(tables.brandDraftAsks)
      .set({ report: draftReportSchema.parse({ leftOut }), state: "ready", steps: null })
      .where(eq(tables.brandDraftAsks.id, askId));

    return { isReady: true, organizationId };
  });

  if (saved.organizationId) {
    revalidateCacheTags([brandTeamTag(saved.organizationId)]);
  }

  return saved.isReady;
}
