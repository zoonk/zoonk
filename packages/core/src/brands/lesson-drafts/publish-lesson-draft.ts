import "server-only";
import { db, eq, matching, tables } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { isUuid } from "@zoonk/utils/uuid";
import { contentFixChangesSchema } from "../../content-fixes/contract";
import { type BrandActor, getBrandActor } from "../_utils/brand-actor";
import { type PublishAnswer, toPublishAnswer } from "../changes/publish-answer";
import { publishBrandChanges } from "../changes/publish-brand-changes";
import { findTranslated } from "../draft-asks/_utils/find-translated";
import { cutPictures } from "./_utils/cut-pictures";
import { toLessonEdits, toNewLesson } from "./_utils/draft-changes";
import { toDraftRequestKey } from "./_utils/draft-request-key";
import { type SavedDraft, findDraft } from "./_utils/find-draft";
import { type PageLesson, findPageLesson } from "./_utils/find-page-lesson";
import { type LessonDraft, listPictureIds } from "./draft-contract";
import { findDraftProblems } from "./draft-problems";
import { mergeDraft } from "./merge-draft";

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

/** The lesson this press made, or made before its answer got lost. */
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
 * since the draft was started. Null once they changed the same words.
 */
function overLive({ draft, live }: SavedDraft, lesson: PageLesson): LessonDraft | null {
  if (!live || !lesson.draft) {
    return draft;
  }

  const was = { ...live, problemId: draft.problemId };
  const theirs = { ...lesson.draft, problemId: draft.problemId };
  const merged = mergeDraft({ mine: draft, theirs, was });
  return merged.theirs.length > 0 ? null : merged.draft;
}

/** The live lesson moved on, so the draft now stands on it, and says both. */
async function moveOnto({ draft, id, live }: SavedDraft, lesson: PageLesson): Promise<void> {
  const now = lesson.draft;

  if (now && live) {
    const { draft: joined } = mergeDraft({ mine: draft, theirs: now, was: live });

    await db
      .update(tables.brandLessonDrafts)
      .set({ draft: joined, live: now })
      .where(eq(tables.brandLessonDrafts.id, id));
  }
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

/**
 * Puts a draft on the company's page: a new lesson, or a live one as the draft says it. The draft is
 * gone the moment it's live. `lessonId` names the lesson from then on.
 */
export async function publishLessonDraft({
  id,
  organizationId: asked,
}: {
  id: string;
  organizationId?: string;
}): Promise<PublishAnswer & { lessonId?: string }> {
  const actor = await getBrandActor({ organizationId: asked, role: "member" });

  if (actor.status !== "ready") {
    return actor;
  }

  const { organizationId } = actor;
  const saved = isUuid(id) ? await findDraft({ id, organizationId }) : null;

  if (!saved) {
    return { status: "notFound" };
  }

  if (findDraftProblems(saved.draft).length > 0) {
    return { status: "invalid" };
  }

  if (saved.lessonId === null) {
    const cut = await cutPictures(saved.draft, actor);

    if (!cut) {
      return { status: "invalid" };
    }

    const originalId = await findTranslated({ draftId: saved.id, organizationId });
    const answer = await publish(actor, { changes: [toNewLesson(cut, originalId)], saved });
    const lessonId = "batchId" in answer ? await findMade(answer.batchId) : null;
    return { ...answer, ...(lessonId && { lessonId }) };
  }

  const lesson = await findPageLesson({ lessonId: saved.lessonId, organizationId });

  if (!lesson) {
    return { status: "notFound" };
  }

  const joined = overLive(saved, lesson);

  if (!joined) {
    await moveOnto(saved, lesson);
    return { status: "changed" };
  }

  const draft = await cutPictures(joined, actor);

  if (!draft) {
    return { status: "invalid" };
  }

  const changes = toLessonEdits({ draft, lesson });
  return { ...(await publish(actor, { changes, saved })), lessonId: lesson.id };
}
