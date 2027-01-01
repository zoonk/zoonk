import "server-only";
import { type LawCard } from "@zoonk/core/requirements/requirement-contract";
import { seeTried } from "@zoonk/core/teams/try/see-tried";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { type LawCourse } from "./law-course-contract";

function toState(lessons: LawCourse["lessons"]): LawCourse["course"] {
  if (lessons.every(({ isWritten }) => isWritten)) {
    return "written";
  }

  return lessons.some(({ isWritten }) => isWritten) ? "writing" : "none";
}

/** Our course on a law, by its lessons. Null for a law none of ours can teach. */
export async function readLawCourse(
  { id: cardId }: LawCard,
  locale: SupportedLocale,
): Promise<LawCourse | null> {
  const seen = await seeTried({ locale, tried: { cardId, kind: "law" } });

  if (seen?.kind !== "course") {
    return null;
  }

  const lessons = seen.lessons.map(({ id, picture, title }) => ({
    isWritten: id !== null,
    picture,
    title,
  }));

  return { course: toState(lessons), lessons };
}
