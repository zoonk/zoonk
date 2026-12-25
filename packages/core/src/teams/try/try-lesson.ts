import "server-only";
import { type Filter, db, matching, tables } from "@zoonk/db";
import { AI_ORG_SLUG } from "@zoonk/utils/org";
import { isUuid } from "@zoonk/utils/uuid";
import {
  type LessonPreview,
  type PreviewCheck,
  checkByCode,
  toLessonPreview,
} from "../../brands/courses/lesson-preview";
import { getLoadedPlayableLesson } from "../../lesson-player/get-playable-library-lesson";
import { systemDb } from "../access/system-db";
import { findOurCompany } from "../our-company";

/** Everybody's choices come in one order, since nothing of a visitor is kept. */
const READER = "visitor";

async function listOurCourseIds(): Promise<string[]> {
  const organizationId = await findOurCompany();

  const editions = organizationId
    ? await systemDb(db, organizationId).query.teamsEditions.findMany({
        columns: { courseId: true },
        where: {
          readyAt: { isNotNull: true },
          training: { cardId: { isNotNull: true }, state: "ready" },
        },
      })
    : [];

  return editions.map(({ courseId }) => courseId);
}

/**
 * A law's course as we wrote it, and zoonk.com's public library. Never a company's or a person's. A lesson's
 * id is a claim, so this is asked for the page and for each answer.
 */
async function whereOpen(): Promise<Filter<"lessons">> {
  return {
    OR: [
      { homeChapter: { homeCourseId: { in: await listOurCourseIds() } } },
      { organization: { slug: AI_ORG_SLUG }, visibility: "public" },
    ],
    contentStatus: "completed",
    ownerId: { isNull: true },
  };
}

/** Nothing is saved and no model answers. Null for a lesson that isn't open to anybody. */
export async function openTriedLesson(lessonId: string): Promise<LessonPreview | null> {
  if (!isUuid(lessonId)) {
    return null;
  }

  const id = lessonId.toLowerCase();

  const isOpen =
    (await db.$count(tables.lessons, matching.lessons({ AND: [{ id }, await whereOpen()] }))) > 0;

  const loaded = isOpen ? await getLoadedPlayableLesson(id) : null;

  return loaded && toLessonPreview({ loaded, reader: READER });
}

export async function checkTriedAnswer(input: unknown): Promise<PreviewCheck> {
  return checkByCode({ input, lesson: await whereOpen(), reader: READER });
}
