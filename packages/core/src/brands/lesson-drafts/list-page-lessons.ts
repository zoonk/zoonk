import "server-only";
import { db } from "@zoonk/db";
import { OWN_FILES_WEB_PATH, toOwnFileUrl } from "@zoonk/utils/user-blobs";
import { getRequestInstant } from "../../learner/facts/request-instant";
import { type BrandRefusal } from "../_utils/brand-actor";
import { type TeamPage, openTeamPage } from "../_utils/team-page";
import { type LessonCover } from "../lessons/company-course";
import { listCompanyCourses } from "../lessons/company-courses";
import { type LessonNumbers, countLessonNumbers } from "../numbers/_utils/lesson-numbers";
import { NUMBERS_DAYS } from "../numbers/get-lesson-numbers";
import { readDraftPictures } from "./_utils/draft-pictures";
import { hasDraftRoom } from "./_utils/draft-room";
import { type LessonDraft, lessonDraftSchema } from "./draft-contract";
import { isSameDraft } from "./merge-draft";

export type PageLessonRow = {
  /** What visitors did over the last `NUMBERS_DAYS`. Null for one that isn't on the page yet. */
  counts: Pick<LessonNumbers, "finished" | "opened" | "wentOn"> | null;
  cover: LessonCover | null;
  id: string;
  /** Someone changed it and hasn't published that. */
  isEdited: boolean;
  /** What it's written in. */
  language: string;
  title: string;
};

function findCover({ screens }: LessonDraft) {
  const first = screens.find((screen) => screen.type === "picture" && screen.pictureId);

  return first?.type === "picture" && first.pictureId
    ? { frame: first.frame, pictureId: first.pictureId }
    : null;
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

/** The page's lessons as its team counts them, in the page's order, and then what nobody sees yet. */
export async function listPageLessons({
  language: asked,
  organizationId: company,
}: { language?: string; organizationId?: string } = {}): Promise<
  | BrandRefusal
  | {
      /** The company may start another one. */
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

  const pictures = await readDraftPictures({
    ids: drafts.flatMap(({ draft }) => findCover(draft)?.pictureId ?? []),
    organizationId,
  });

  return {
    canAdd,
    drafts: drafts.map(({ draft, id }) => {
      const cover = findCover(draft);
      const picture = pictures.find((row) => row.id === cover?.pictureId);

      return {
        counts: null,
        cover: cover && picture ? { ...picture, frame: cover.frame } : null,
        id,
        isEdited: false,
        language: draft.language,
        title: draft.title,
      };
    }),
    lessons: courses.flatMap(({ cover, language, lessons }) =>
      lessons.map(({ id, title }) => ({
        counts: counts.get(id) ?? { finished: 0, opened: 0, wentOn: 0 },
        cover: cover && {
          ...cover,
          url: toOwnFileUrl({ baseUrl: OWN_FILES_WEB_PATH, url: cover.url }),
        },
        id,
        isEdited: edited.has(id),
        language,
        title,
      })),
    ),
    page,
    status: "ready",
  };
}
