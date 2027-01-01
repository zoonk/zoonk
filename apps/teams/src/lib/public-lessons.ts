import "server-only";
import { findLawCourse } from "@zoonk/core/requirements/course-hours";
import { type LawCard } from "@zoonk/core/requirements/requirement-contract";
import {
  type OurCourse,
  readOurCourse,
  tagOurCourses,
} from "@zoonk/core/teams/required/read-our-course";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { cacheLife } from "next/cache";
import { readWords } from "./read-words";

export type PublicLesson = Pick<OurCourse["lessons"][number], "id" | "picture" | "title">;

async function readCourse(cardId: string, locale: SupportedLocale): Promise<OurCourse | null> {
  "use cache";
  cacheLife("days");
  await tagOurCourses();
  return readOurCourse({ cardId, locale });
}

/**
 * A law's course on its public page: to open while it's whole in the page's language, and by its lessons' names
 * and pictures before that. Null for a law none of ours can teach.
 */
export async function readPublicLessons(
  card: LawCard,
  locale: SupportedLocale,
): Promise<readonly PublicLesson[] | null> {
  const course = findLawCourse(card);
  const ours = course && (await readCourse(card.id, locale));

  if (!ours) {
    return null;
  }

  return ours.language === locale
    ? ours.lessons
    : course.lessons.map(({ title }, place) => ({
        id: null,
        picture: ours.lessons[place]?.picture ?? null,
        title: readWords(title, locale),
      }));
}
