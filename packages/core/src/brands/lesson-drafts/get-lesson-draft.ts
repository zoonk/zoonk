import "server-only";
import { isUuid } from "@zoonk/utils/uuid";
import { toOriginId } from "../../content-fixes/_utils/origin-id";
import { getRequestInstant } from "../../learner/facts/request-instant";
import { type BrandRefusal } from "../_utils/brand-actor";
import { getBrandReader } from "../_utils/brand-reader";
import { type LessonChange, readApplied, readHistory } from "../courses/_utils/lesson-history";
import { findTranslated } from "../draft-asks/_utils/find-translated";
import { type LessonEmbed, findLessonEmbed } from "../lessons/embed/find-lesson-embed";
import { NUMBERS_DAYS, countLessonNumbers } from "../numbers/_utils/lesson-numbers";
import { readDraftPictures } from "./_utils/draft-pictures";
import { hasDraftRoom } from "./_utils/draft-room";
import { findDraft } from "./_utils/find-draft";
import { type PageLesson, findPageLesson } from "./_utils/find-page-lesson";
import { type DraftPicture, type LessonDraft, listPictureIds } from "./draft-contract";
import { isSameDraft } from "./merge-draft";

/** Visits over the last `NUMBERS_DAYS`. */
export type DraftNumbers = {
  opened: number;
  /** How many got to each screen, by its id. */
  reached: Record<string, number>;
  wentOn: number;
};

export type EditedPageLesson = {
  /** The company has room to work on it: a plan, or this is its one free lesson. */
  canEdit: boolean;
  /** Null for one that isn't on the page yet. */
  course: {
    id: string;
    isHidden: boolean;
    /** Its team published it. Until then a course's lessons go live with it, never by themselves. */
    isLive: boolean;
    isSeries: boolean;
    /** What hiding and showing it name. */
    placeId: string;
    slug: string;
    title: string;
  } | null;
  /** Every course that has it, which a change here reaches. A lesson by itself has none. */
  courses: { id: string; title: string }[];
  /** Null for a lesson on the page that holds something this editor has no place for. */
  draft: LessonDraft | null;
  /** Null while nobody else can open the lesson. */
  embed: LessonEmbed | null;
  history: LessonChange[];
  /** What names it: the lesson's, or the draft's until it's live. */
  id: string;
  isEdited: boolean;
  /** One more language of a lesson on the page, which stands under that one's cover. */
  isTranslation: boolean;
  numbers: DraftNumbers | null;
  pictures: DraftPicture[];
  /** Its address within its course. Null for a lesson by itself, or one that isn't there yet. */
  slug: string | null;
};

async function findEdited(place: { id: string; organizationId: string }) {
  const saved = await findDraft(place);
  const lessonId = saved ? saved.lessonId : place.id;

  const live =
    lessonId === null
      ? null
      : await findPageLesson({ lessonId, organizationId: place.organizationId });

  const isTranslation = live
    ? live.course.id !== live.course.placeId
    : (await findTranslated({ draftId: place.id, organizationId: place.organizationId })) !== null;

  if (!saved) {
    return live && { draft: live.draft, id: live.id, isEdited: false, isTranslation, live };
  }

  const isEdited = !saved.live || !isSameDraft(saved.draft, saved.live);
  return { draft: saved.draft, id: live?.id ?? saved.id, isEdited, isTranslation, live };
}

async function readLiveHistory({
  live: { id, skillIds },
  organizationId,
}: {
  live: PageLesson;
  organizationId: string;
}): Promise<LessonChange[]> {
  const applied = await readApplied({ itemIds: [], lessonId: id, organizationId, skillIds });
  return readHistory({ applied, editor: { organizationId, product: "brands" } });
}

async function readNumbers({
  live: { id, steps },
  organizationId,
}: {
  live: PageLesson;
  organizationId: string;
}): Promise<DraftNumbers | null> {
  const now = await getRequestInstant();

  const [found] = await countLessonNumbers({
    days: NUMBERS_DAYS,
    lessonId: id,
    now,
    organizationId,
  });

  if (!found || found.opened === 0) {
    return null;
  }

  const counts = new Map(found.screens.map(({ reached, stepId }) => [stepId, reached]));

  return {
    opened: found.opened,
    reached: Object.fromEntries(steps.map((step) => [toOriginId(step), counts.get(step.id) ?? 0])),
    wentOn: found.wentOn,
  };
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

  const { draft, id: ownId, isEdited, isTranslation, live } = found;

  const [canEdit, embed, history, numbers, pictures] = await Promise.all([
    hasDraftRoom({ organizationId }),
    live ? findLessonEmbed({ lessonId: live.id, organizationId }) : null,
    live ? readLiveHistory({ live, organizationId }) : [],
    live ? readNumbers({ live, organizationId }) : null,
    draft ? readDraftPictures({ ids: listPictureIds(draft), organizationId }) : [],
  ]);

  return {
    lesson: {
      canEdit,
      course: live?.course ?? null,
      courses: live?.courses ?? [],
      draft,
      embed,
      history,
      id: ownId,
      isEdited,
      isTranslation,
      numbers,
      pictures,
      slug: live?.slug ?? null,
    },
    status: "ready",
  };
}
