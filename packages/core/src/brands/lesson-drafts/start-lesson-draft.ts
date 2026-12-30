import "server-only";
import { db, eq, tables } from "@zoonk/db";
import { lockCourseHome } from "@zoonk/db/course-home";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { brandTeamTag } from "../../cache/tags";
import { type BrandRefusal, getBrandActor } from "../_utils/brand-actor";
import { hasDraftRoom } from "./_utils/draft-room";
import { findDraft } from "./_utils/find-draft";
import { startLessonDraftSchema } from "./draft-contract";

/** Saves a new lesson for the team to go on with, on any of their devices. Nobody else sees it. */
export async function startLessonDraft({
  input,
  organizationId: asked,
}: {
  input: unknown;
  organizationId?: string;
}): Promise<BrandRefusal | { status: "invalid" | "started" | "subscriptionNeeded" }> {
  const actor = await getBrandActor({ organizationId: asked, role: "member" });

  if (actor.status !== "ready") {
    return actor;
  }

  const { organizationId } = actor;
  const parsed = startLessonDraftSchema.safeParse(input);

  if (!parsed.success) {
    return { status: "invalid" };
  }

  const { draft, id } = parsed.data;

  const status = await db.transaction(async (tx) => {
    await lockCourseHome({ homeId: organizationId, transaction: tx });

    if (await findDraft({ id, organizationId }, tx)) {
      return "started" as const;
    }

    // The device picks the id, and one a lesson or a course has would pass for that one.
    const isTaken = await Promise.all([
      tx.$count(tables.lessons, eq(tables.lessons.id, id)),
      tx.$count(tables.courses, eq(tables.courses.id, id)),
    ]);

    if (isTaken.some((count) => count > 0)) {
      return "invalid" as const;
    }

    if (!(await hasDraftRoom({ adds: 1, organizationId }, tx))) {
      return "subscriptionNeeded" as const;
    }

    const added = await tx
      .insert(tables.brandLessonDrafts)
      .values({ draft, id, organizationId })
      .onConflictDoNothing()
      .returning({ id: tables.brandLessonDrafts.id });

    return added.length > 0 ? ("started" as const) : ("invalid" as const);
  });

  revalidateCacheTags([brandTeamTag(organizationId)]);
  return { status };
}
