import "server-only";
import { type TransactionClient, db, eq, tables } from "@zoonk/db";
import { lockCourseHome } from "@zoonk/db/course-home";
import { type BrandRefusal, getBrandActor } from "../_utils/brand-actor";
import { readDraftPictures } from "./_utils/draft-pictures";
import { hasDraftRoom } from "./_utils/draft-room";
import { type SavedDraft, findDraft } from "./_utils/find-draft";
import { findPageLesson } from "./_utils/find-page-lesson";
import {
  type DraftPicture,
  type LessonDraft,
  lessonDraftSchema,
  listPictureIds,
  saveLessonDraftSchema,
} from "./draft-contract";
import { type TheirWords, isSameDraft, mergeDraft } from "./merge-draft";

export type SaveDraftAnswer =
  | BrandRefusal
  | { status: "invalid" | "subscriptionNeeded" }
  | {
      /** With what a colleague wrote meanwhile. */
      draft: LessonDraft;
      pictures: DraftPicture[];
      status: "saved";
      theirs: TheirWords[];
    };

type Found = Pick<SavedDraft, "draft"> & { isNew: boolean; lessonId: string | null };

/** The draft as it is, or a lesson on the page nobody is changing yet, which this starts. */
async function findCurrent(
  tx: TransactionClient,
  place: { id: string; organizationId: string },
): Promise<(Found & { id: string }) | null> {
  const saved = await findDraft(place, tx);

  if (saved) {
    return { ...saved, isNew: false };
  }

  const lesson = await findPageLesson({ ...place, lessonId: place.id }, tx);

  return lesson?.draft
    ? { draft: lesson.draft, id: crypto.randomUUID(), isNew: true, lessonId: lesson.id }
    : null;
}

/**
 * Saves what someone wrote over a lesson for its team, none of it live. What a colleague saved
 * meanwhile is joined with it, and where both wrote, the later stays and they read the other's.
 */
export async function saveLessonDraft({
  input,
  organizationId: asked,
}: {
  input: unknown;
  organizationId?: string;
}): Promise<SaveDraftAnswer> {
  const actor = await getBrandActor({ organizationId: asked, role: "member" });

  if (actor.status !== "ready") {
    return actor;
  }

  const { organizationId } = actor;
  const parsed = saveLessonDraftSchema.safeParse(input);

  if (!parsed.success) {
    return { status: "invalid" };
  }

  const { draft: mine, id, was } = parsed.data;

  const saved = await db.transaction(async (tx) => {
    await lockCourseHome({ homeId: organizationId, transaction: tx });
    const current = await findCurrent(tx, { id, organizationId });

    if (!current) {
      return { status: "notFound" as const };
    }

    if (!(await hasDraftRoom({ organizationId }, tx))) {
      return { status: "subscriptionNeeded" as const };
    }

    const merged = mergeDraft({ mine, theirs: current.draft, was });

    // What it is and what it's in never change once it's made.
    const { kind, language } = current.draft;
    const joined = lessonDraftSchema.safeParse({ ...merged.draft, kind, language });

    // Two people's screens together can be more than a draft holds.
    if (!joined.success) {
      return { status: "invalid" as const };
    }

    const draft = joined.data;
    const answer = { draft, status: "saved" as const, theirs: merged.theirs };

    // A device asks what a colleague wrote with nothing new of its own.
    if (isSameDraft(draft, current.draft)) {
      return answer;
    }

    if (current.isNew) {
      const { draft: live, id: draftId, lessonId } = current;

      await tx
        .insert(tables.brandLessonDrafts)
        .values({ draft, id: draftId, lessonId, live, organizationId });
    } else {
      await tx
        .update(tables.brandLessonDrafts)
        .set({ draft })
        .where(eq(tables.brandLessonDrafts.id, current.id));
    }

    return answer;
  });

  if (saved.status !== "saved") {
    return saved;
  }

  return {
    ...saved,
    pictures: await readDraftPictures({ ids: listPictureIds(saved.draft), organizationId }),
  };
}
