import { getGivenPath, getNextPath, getPracticePath } from "@/lib/learn-paths";
import { getFinishPath } from "@/lib/required-paths";
import { type TodayItem } from "@zoonk/core/teams/today/see-today";

/** Where something opens. A course goes straight on where they left it. Null: it's done here, with its button. */
export function getHref(company: string, item: TodayItem): string | null {
  const { id, isStarted, kind, nextLessonId, situationId, waitsFor } = item;

  if (kind === "situation" && situationId) {
    return getPracticePath({ company, situationId, workId: id });
  }

  if (kind !== "training") {
    return null;
  }

  if (waitsFor === "signature") {
    return getFinishPath(company, id);
  }

  const next = getNextPath({
    company,
    givenId: id,
    isStarted,
    lessonId: nextLessonId,
    practice: waitsFor === "practice" ? situationId : null,
  });

  return next ?? getGivenPath(company, id);
}
