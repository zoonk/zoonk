import "server-only";
import { db } from "@zoonk/db";
import { OWN_FILES_WEB_PATH, toOwnFileUrl } from "@zoonk/utils/user-blobs";
import { getRequestInstant } from "../../learner/facts/request-instant";
import { type BrandRefusal } from "../_utils/brand-actor";
import { type TeamPage, openTeamPage } from "../_utils/team-page";
import { type LessonCover } from "../lessons/company-course";
import { listCompanyCourses } from "../lessons/company-courses";
import { findCoverDrawings } from "../lessons/cover-drawing-files";
import { OWN_PICTURE } from "../lessons/cover-drawings";
import {
  type LessonNumbers,
  NUMBERS_DAYS,
  countLessonNumbers,
} from "../numbers/_utils/lesson-numbers";
import { readDraftPictures } from "./_utils/draft-pictures";
import { hasDraftRoom } from "./_utils/draft-room";
import { type LessonDraft, lessonDraftSchema } from "./draft-contract";
import { isSameDraft } from "./merge-draft";

export type PageLessonRow = {
  /** What visitors did over the last `NUMBERS_DAYS`. Null for one that isn't on the page yet. */
  counts: Pick<LessonNumbers, "finished" | "opened" | "wentOn"> | null;
  cover: LessonCover;
  id: string;
  isEdited: boolean;
  language: string;
  /** What the lessons it's one of go by on the page. Null for one on its own. */
  series: string | null;
  title: string;
};

function findOwnPicture({ cover, screens }: LessonDraft) {
  const first = screens.find((screen) => screen.type === "picture" && screen.pictureId);

  return cover === OWN_PICTURE && first?.type === "picture" && first.pictureId
    ? { frame: first.frame, pictureId: first.pictureId }
    : null;
}

async function readDraftCovers({
  drafts,
  organizationId,
}: {
  drafts: readonly LessonDraft[];
  organizationId: string;
}): Promise<(draft: LessonDraft) => LessonCover> {
  const [drawings, pictures] = await Promise.all([
    findCoverDrawings(drafts.flatMap(({ cover }) => cover ?? [])),
    readDraftPictures({
      ids: drafts.flatMap((draft) => findOwnPicture(draft)?.pictureId ?? []),
      organizationId,
    }),
  ]);

  return (draft) => {
    const own = findOwnPicture(draft);
    const picture = pictures.find(({ id }) => id === own?.pictureId);

    return {
      drawing: drawings.get(draft.cover ?? "") ?? null,
      picture: own && picture ? { ...picture, frame: own.frame } : null,
    };
  };
}

/** A file of the company's own, at an address its team can open before the page is live. */
function toTeamCover({ drawing, picture }: LessonCover): LessonCover {
  return {
    drawing,
    picture: picture && {
      ...picture,
      url: toOwnFileUrl({ baseUrl: OWN_FILES_WEB_PATH, url: picture.url }),
    },
  };
}

async function readDrafts(organizationId: string) {
  const rows = await db.query.brandLessonDrafts.findMany({
    orderBy: { updatedAt: "desc" },
    where: { organizationId },
  });

  return rows.map(({ draft, live, ...row }) => {
    const saved = lessonDraftSchema.parse(draft);

    return {
      ...row,
      draft: saved,
      isEdited: live !== null && !isSameDraft(saved, lessonDraftSchema.parse(live)),
    };
  });
}

export async function listPageLessons({
  language: asked,
  organizationId: company,
}: { language?: string; organizationId?: string } = {}): Promise<
  | BrandRefusal
  | {
      canAdd: boolean;
      drafts: PageLessonRow[];
      lessons: PageLessonRow[];
      page: TeamPage;
      status: "ready";
    }
> {
  "use cache: private";

  const opened = await openTeamPage({ asked, company });

  if (opened.status !== "ready") {
    return opened;
  }

  const { organizationId, page } = opened;

  const now = await getRequestInstant();

  const [courses, numbers, saved, canAdd] = await Promise.all([
    listCompanyCourses({ language: page.language, organizationId }),
    countLessonNumbers({ days: NUMBERS_DAYS, now, organizationId }),
    readDrafts(organizationId),
    hasDraftRoom({ adds: 1, organizationId }),
  ]);

  const drafts = saved.filter(({ lessonId }) => lessonId === null);
  const edited = new Set(saved.flatMap(({ isEdited, lessonId }) => (isEdited && lessonId) || []));
  const counts = new Map(numbers.map((row) => [row.lessonId, row]));

  const coverOf = await readDraftCovers({
    drafts: drafts.map(({ draft }) => draft),
    organizationId,
  });

  return {
    canAdd,
    drafts: drafts.map(({ draft, id }) => ({
      counts: null,
      cover: coverOf(draft),
      id,
      isEdited: false,
      language: draft.language,
      series: null,
      title: draft.title,
    })),
    lessons: courses.flatMap(({ cover, language, lessons, title: series }) =>
      lessons.map(({ id, title }) => ({
        counts: counts.get(id) ?? { finished: 0, opened: 0, wentOn: 0 },
        cover: toTeamCover(cover),
        id,
        isEdited: edited.has(id),
        language,
        series: lessons.length > 1 ? series : null,
        title,
      })),
    ),
    page,
    status: "ready",
  };
}
