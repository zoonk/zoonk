import "server-only";
import { type LessonWhereInput, prisma } from "@zoonk/db";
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
import { findVisitorPlace } from "./visitor";

/** Everybody's choices come in one order, since nothing of a visitor is kept. */
const READER = "visitor";

/** The courses of ours on what laws ask, once every lesson of a language is written. */
async function listOurCourseIds(): Promise<string[]> {
  const organizationId = await findVisitorPlace();

  const editions = organizationId
    ? await systemDb(prisma, organizationId).teamsEdition.findMany({
        select: { courseId: true },
        where: { readyAt: { not: null }, training: { cardId: { not: null }, state: "ready" } },
      })
    : [];

  return editions.map(({ courseId }) => courseId);
}

/**
 * The lessons anybody may open before an account: a law's course as we wrote it, and zoonk.com's public library.
 * Never a company's or a person's. A lesson's id is a claim, so this is asked for the page and for each answer.
 */
async function whereOpen(): Promise<LessonWhereInput> {
  return {
    OR: [
      { homeChapter: { homeCourseId: { in: await listOurCourseIds() } } },
      { organization: { slug: AI_ORG_SLUG }, visibility: "public" },
    ],
    contentStatus: "completed",
    ownerId: null,
  };
}

/** One of them whole, as people take it. Nothing is saved and no model answers. Null for any other. */
export async function openTriedLesson(lessonId: string): Promise<LessonPreview | null> {
  if (!isUuid(lessonId)) {
    return null;
  }

  const id = lessonId.toLowerCase();
  const isOpen = (await prisma.lesson.count({ where: { AND: [{ id }, await whereOpen()] } })) > 0;
  const loaded = isOpen ? await getLoadedPlayableLesson(id) : null;

  return loaded && toLessonPreview({ loaded, reader: READER });
}

/** What an answer in one of them is worth, by code alone. */
export async function checkTriedAnswer(input: unknown): Promise<PreviewCheck> {
  return checkByCode({ input, lesson: await whereOpen(), reader: READER });
}
