import "server-only";
import { isUuid } from "@zoonk/utils/uuid";
import { type BrandRefusal } from "../_utils/brand-actor";
import { getBrandReader } from "../_utils/brand-reader";
import { type LessonChange, readApplied, readHistory } from "../courses/_utils/lesson-history";
import { readDraftPictures } from "./_utils/draft-pictures";
import { hasDraftRoom } from "./_utils/draft-room";
import { findDraft } from "./_utils/find-draft";
import { type PageLesson, findPageLesson } from "./_utils/find-page-lesson";
import { type DraftPicture, type LessonDraft, listPictureIds } from "./draft-contract";
import { isSameDraft } from "./merge-draft";

export type EditedPageLesson = {
  /** The company has room to work on it: a plan, or this is its one free lesson. */
  canEdit: boolean;
  /** Null for one that isn't on the page yet. */
  course: {
    id: string;
    isHidden: boolean;
    isSeries: boolean;
    /** What hiding and showing it name. */
    placeId: string;
    slug: string;
    title: string;
  } | null;
  /** Null for a lesson on the page that holds something this editor has no place for. */
  draft: LessonDraft | null;
  history: LessonChange[];
  /** What names it: the lesson's, or the draft's until it's live. */
  id: string;
  /** Says something its page doesn't yet. */
  isEdited: boolean;
  pictures: DraftPicture[];
  /** From 1, in its course. */
  place: number;
};

/** What someone goes on with: a draft over the live lesson, the lesson alone, or a draft alone. */
async function findEdited(place: { id: string; organizationId: string }) {
  const saved = await findDraft(place);
  const lessonId = saved ? saved.lessonId : place.id;

  const live =
    lessonId === null
      ? null
      : await findPageLesson({ lessonId, organizationId: place.organizationId });

  if (!saved) {
    return live && { draft: live.draft, id: live.id, isEdited: false, live };
  }

  const isEdited = !saved.live || !isSameDraft(saved.draft, saved.live);
  return { draft: saved.draft, id: live?.id ?? saved.id, isEdited, live };
}

async function readLiveHistory({
  live: { id, skillIds },
  organizationId,
}: {
  live: PageLesson;
  organizationId: string;
}): Promise<LessonChange[]> {
  const applied = await readApplied({ itemIds: [], lessonId: id, organizationId, skillIds });
  return readHistory({ applied, organizationId });
}

/** A lesson of the company's page as its team makes it: the draft if there's one, or as it's live. */
export async function getLessonDraft({
  id,
  organizationId: asked,
}: {
  id: string;
  organizationId?: string;
}): Promise<BrandRefusal | { lesson: EditedPageLesson; status: "ready" }> {
  "use cache: private";

  const reader = await getBrandReader(asked);

  if (reader.status !== "ready") {
    return reader;
  }

  const { organizationId } = reader;
  const found = isUuid(id) ? await findEdited({ id, organizationId }) : null;

  if (!found) {
    return { status: "notFound" };
  }

  const { draft, id: ownId, isEdited, live } = found;

  const [canEdit, history, pictures] = await Promise.all([
    hasDraftRoom({ id: ownId, organizationId }),
    live ? readLiveHistory({ live, organizationId }) : [],
    draft ? readDraftPictures({ ids: listPictureIds(draft), organizationId }) : [],
  ]);

  return {
    lesson: {
      canEdit,
      course: live?.course ?? null,
      draft,
      history,
      id: ownId,
      isEdited,
      pictures,
      place: live?.place ?? 1,
    },
    status: "ready",
  };
}
