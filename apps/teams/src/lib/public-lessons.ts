import "server-only";
import { findLawCourse } from "@zoonk/core/requirements/course-hours";
import { type LawCard } from "@zoonk/core/requirements/requirement-contract";
import { listReadyLaws } from "@zoonk/core/teams/required/list-ready-laws";
import { type SeenTry, seeTried } from "@zoonk/core/teams/try/see-tried";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { cacheLife } from "next/cache";
import { readWords } from "./read-words";

export type PublicLesson = Extract<SeenTry, { kind: "course" }>["lessons"][number];

async function readWritten(cardId: string, locale: SupportedLocale): Promise<PublicLesson[]> {
  "use cache";
  cacheLife("days");

  const seen = await seeTried({ locale, tried: { cardId, kind: "law" } });
  return seen?.kind === "course" ? seen.lessons : [];
}

/**
 * A law's course on its public page: to open while it's whole in the page's language, and by the names of its lessons
 * before that. Null for a law none of ours can teach.
 */
export async function readPublicLessons(
  card: LawCard,
  locale: SupportedLocale,
): Promise<readonly PublicLesson[] | null> {
  const course = findLawCourse(card);

  if (!course) {
    return null;
  }

  const ready = await listReadyLaws();

  return ready[card.id]?.includes(locale)
    ? readWritten(card.id, locale)
    : course.lessons.map(({ title }) => ({
        id: null,
        picture: null,
        title: readWords(title, locale),
      }));
}
