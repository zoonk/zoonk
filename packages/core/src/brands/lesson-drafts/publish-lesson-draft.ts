import "server-only";
import { db, matching, tables } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { brandTeamTag } from "../../cache/tags";
import { contentFixChangesSchema } from "../../content-fixes/contract";
import { type BrandActor, getBrandActor } from "../_utils/brand-actor";
import { type PublishAnswer, toPublishAnswer } from "../changes/publish-answer";
import { publishBrandChanges } from "../changes/publish-brand-changes";
import { findTranslated } from "../draft-asks/_utils/find-translated";
import { toLessonEdits, toNewLesson } from "./_utils/draft-changes";
import { toDraftRequestKey } from "./_utils/draft-request-key";
import { type SavedDraft, findDraft } from "./_utils/find-draft";
import { type PageLesson, findPageLesson } from "./_utils/find-page-lesson";
import { type LessonDraft, listPictureIds, publishLessonDraftSchema } from "./draft-contract";
import { findDraftProblems } from "./draft-problems";
import { isSameDraft, mergeDraft } from "./merge-draft";

/** A draft can wait longer than a picture nobody used, so its own are kept through its publishing. */
async function keepPictures({
  draft,
  organizationId,
}: {
  draft: LessonDraft;
  organizationId: string;
}) {
  await db
    .update(tables.brandAttachments)
    .set({ expiresAt: new Date(Date.now() + MS_PER_DAY) })
    .where(
      matching.brandAttachments({
        batchId: { isNull: true },
        id: { in: listPictureIds(draft) },
        organizationId,
      }),
    );
}

async function findMade(batchId: string): Promise<string | null> {
  const fixes = await db.query.contentFixes.findMany({
    columns: { changes: true },
    where: { batchId },
  });

  const made = fixes
    .flatMap(({ changes }) => contentFixChangesSchema.parse(changes))
    .flatMap((change) =>
      change.op === "create" && change.model === "Course"
        ? change.row.chapters.flatMap(({ lessons }) => lessons.map(({ id }) => id))
        : [],
    );

  return made[0] ?? null;
}

/**
 * What the draft says over the lesson as it's live now, which its team or their AI may have changed
 * since the draft was started. Null once they changed the same thing.
 */
function overLive({ draft, live }: SavedDraft, lesson: PageLesson): LessonDraft | null {
  if (!live || !lesson.draft) {
    return draft;
  }

  const was = { ...live, problemId: draft.problemId };
  const theirs = { ...lesson.draft, problemId: draft.problemId };
  const merged = mergeDraft({ mine: draft, theirs, was });
  return merged.isContested ? null : merged.draft;
}

/** What a colleague wrote in it since stays, and the next press reads it. */
async function moveOnto(
  { draft, id, live, updatedAt }: SavedDraft,
  lesson: PageLesson,
): Promise<void> {
  const now = lesson.draft;

  if (now && live) {
    const { draft: joined } = mergeDraft({ mine: draft, theirs: now, was: live });

    await db
      .update(tables.brandLessonDrafts)
      .set({ draft: joined, live: now })
      .where(matching.brandLessonDrafts({ id, updatedAt: { eq: updatedAt } }));
  }
}

/** For a draft that says what's live, such as with one more space. What a colleague wrote in it since stays. */
async function clearDraft(
  { organizationId }: BrandActor,
  { id, updatedAt }: SavedDraft,
): Promise<void> {
  await db
    .delete(tables.brandLessonDrafts)
    .where(matching.brandLessonDrafts({ id, updatedAt: { eq: updatedAt } }));

  revalidateCacheTags([brandTeamTag(organizationId)]);
}

async function publish(
  { organizationId }: BrandActor,
  { changes, saved }: { changes: readonly object[]; saved: SavedDraft },
): Promise<PublishAnswer> {
  await keepPictures({ draft: saved.draft, organizationId });

  return toPublishAnswer(
    await publishBrandChanges({
      input: {
        fixes: changes.map((change) => ({ changes: [change] })),
        requestKey: toDraftRequestKey(saved),
      },
      organizationId,
    }),
  );
}

type DraftAnswer = PublishAnswer & { lessonId?: string };

async function publishNew(actor: BrandActor, saved: SavedDraft): Promise<DraftAnswer> {
  if (findDraftProblems(saved.draft).length > 0) {
    return { status: "invalid" };
  }

  const { organizationId } = actor;
  const originalId = await findTranslated({ draftId: saved.id, organizationId });
  const answer = await publish(actor, { changes: [toNewLesson(saved.draft, originalId)], saved });
  const lessonId = "batchId" in answer ? await findMade(answer.batchId) : null;
  return { ...answer, ...(lessonId && { lessonId }) };
}

async function publishEdits(
  actor: BrandActor,
  { lessonId, saved }: { lessonId: string; saved: SavedDraft },
): Promise<DraftAnswer> {
  const lesson = await findPageLesson({ lessonId, organizationId: actor.organizationId });

  if (!lesson) {
    return { status: "notFound" };
  }

  if (findDraftProblems(saved.draft, { hasCover: !lesson.course.isSeries }).length > 0) {
    return { status: "invalid" };
  }

  const draft = overLive(saved, lesson);

  if (!draft) {
    await moveOnto(saved, lesson);
    return { status: "changed" };
  }

  const changes = toLessonEdits({ draft, lesson });

  if (changes.length === 0) {
    await clearDraft(actor, saved);
    return { lessonId: lesson.id, status: "published" };
  }

  return { ...(await publish(actor, { changes, saved })), lessonId: lesson.id };
}

/**
 * Puts a draft on the company's page: a new lesson, or a live one as the draft says it. The draft is
 * gone the moment it's live. `lessonId` names the lesson from then on. It comes with the draft as
 * the person who pressed has it, so what a colleague saved since never goes live unseen.
 */
export async function publishLessonDraft({
  input,
  organizationId: asked,
}: {
  input: unknown;
  organizationId?: string;
}): Promise<DraftAnswer> {
  const actor = await getBrandActor({ organizationId: asked, role: "member" });

  if (actor.status !== "ready") {
    return actor;
  }

  const { data: seen } = publishLessonDraftSchema.safeParse(input);
  const saved = seen && (await findDraft({ id: seen.id, organizationId: actor.organizationId }));

  if (!saved) {
    return { status: "notFound" };
  }

  if (!isSameDraft(saved.draft, seen.draft)) {
    return { status: "changed" };
  }

  return saved.lessonId === null
    ? publishNew(actor, saved)
    : publishEdits(actor, { lessonId: saved.lessonId, saved });
}
