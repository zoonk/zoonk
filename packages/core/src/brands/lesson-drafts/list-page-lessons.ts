import "server-only";
import { db } from "@zoonk/db";
import { OWN_FILES_WEB_PATH, toOwnFileUrl } from "@zoonk/utils/user-blobs";
import { getRequestInstant } from "../../learner/facts/request-instant";
import { type BrandRefusal } from "../_utils/brand-actor";
import { type TeamPage, openTeamPage } from "../_utils/team-page";
import { type LessonCover } from "../lessons/company-course";
import { listCompanyCourses } from "../lessons/company-courses";
import { isCourse, listCourseLessons } from "../lessons/course-lessons";
import { getIconLine } from "../lessons/cover-icon";
import { OWN_PICTURE } from "../lessons/cover-icons";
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
  counts: Pick<LessonNumbers, "embedded" | "finished" | "opened" | "wentOn"> | null;
  cover: LessonCover;
  id: string;
  isEdited: boolean;
  language: string;
  title: string;
};

/** A course of the page. Its lessons are on its own screen. */
export type PageCourseRow = {
  cover: LessonCover;
  id: string;
  /** Its team published it. */
  isLive: boolean;
  language: string;
  /** How many it has, the ones nobody wrote yet included. */
  lessons: number;
  title: string;
};

const NO_VISITS = { finished: 0, opened: 0, wentOn: 0 };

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
  const pictures = await readDraftPictures({
    ids: drafts.flatMap((draft) => findOwnPicture(draft)?.pictureId ?? []),
    organizationId,
  });

  return (draft) => {
    const own = findOwnPicture(draft);
    const picture = pictures.find(({ id }) => id === own?.pictureId);

    return {
      icon: getIconLine(draft.cover),
      picture: own && picture ? { ...picture, frame: own.frame } : null,
    };
  };
}

/** A file of the company's own, at an address its team can open before the page is live. */
function toTeamCover({ icon, picture }: LessonCover): LessonCover {
  return {
    icon,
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

/** The courses someone is still making, the newest first. */
async function listWaitingCourses(organizationId: string): Promise<PageCourseRow[]> {
  const rows = await db.query.academyCourses.findMany({
    orderBy: { courseId: "desc" },
    where: {
      course: { archivedAt: { isNull: true }, organizationId },
      kind: { isNotNull: true },
      originalId: { isNull: true },
      position: { isNull: true },
    },
    with: {
      course: {
        columns: { title: true },
        with: {
          courseChapters: {
            columns: {},
            with: { chapter: { columns: {}, with: { lessons: { columns: { lessonId: true } } } } },
          },
        },
      },
    },
  });

  return rows.map(({ course, courseId, icon, language }) => ({
    cover: { icon: getIconLine(icon), picture: null },
    id: courseId,
    isLive: false,
    language,
    lessons: course.courseChapters.flatMap(({ chapter }) => chapter.lessons).length,
    title: course.title,
  }));
}

export async function listPageLessons({
  language: asked,
  organizationId: company,
}: { language?: string; organizationId?: string } = {}): Promise<
  | BrandRefusal
  | {
      canAdd: boolean;
      /** The page's, in its order, then the ones that aren't on it yet. */
      courses: PageCourseRow[];
      drafts: PageLessonRow[];
      /** The lessons by themselves. */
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

  const [courses, waiting, numbers, saved, canAdd] = await Promise.all([
    listCompanyCourses({ language: page.language, organizationId }),
    listWaitingCourses(organizationId),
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
    courses: [
      ...courses
        .filter((course) => isCourse(course))
        .map((course) => ({
          cover: toTeamCover(course.cover),
          id: course.id,
          isLive: true,
          language: course.language,
          lessons: listCourseLessons(course).length,
          title: course.title,
        })),
      ...waiting,
    ],
    drafts: drafts.map(({ draft, id }) => ({
      counts: null,
      cover: coverOf(draft),
      id,
      isEdited: false,
      language: draft.language,
      title: draft.title,
    })),
    lessons: courses.flatMap((course) =>
      (isCourse(course) ? [] : listCourseLessons(course)).map(({ id, title }) => ({
        counts: counts.get(id) ?? { ...NO_VISITS, embedded: NO_VISITS },
        cover: toTeamCover(course.cover),
        id,
        isEdited: edited.has(id),
        language: course.language,
        title,
      })),
    ),
    page,
    status: "ready",
  };
}
