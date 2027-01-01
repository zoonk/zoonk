import { useAsked } from "@/components/given/asked-words";
import { getCompanyWordsPath, getLessonPath, getPracticePath } from "@/lib/learn-paths";
import { getFinishPath } from "@/lib/required-paths";
import { type FinishedLesson } from "@zoonk/core/teams/lessons/finish-lesson";
import { useExtracted } from "next-intl";

export type EndPlace = {
  company: string;
  courseTitle: string;
  givenId: string;
  lessonId: string;
  lessonTitle: string;
  situationId: string | null;
};

type Next = { href: string; label: string; title: string | null };

/** What comes after a lesson in its course. */
export function useNext({
  finished,
  place,
}: {
  finished: FinishedLesson;
  place: EndPlace;
}): Next | null {
  const t = useExtracted();
  const { companyWords } = useAsked();
  const { company, givenId, situationId } = place;
  const { next, waitsFor } = finished;

  if (waitsFor[0] === "companyWords") {
    return {
      href: getCompanyWordsPath(company, givenId),
      label: t("Go on"),
      title: companyWords.title,
    };
  }

  if (next) {
    return {
      href: getLessonPath({ company, givenId, lessonId: next.id }),
      label: t("Next lesson"),
      title: next.title,
    };
  }

  if (waitsFor[0] === "practice" && situationId) {
    return {
      href: getPracticePath({ company, situationId, workId: givenId }),
      label: t({
        description: "A button. Opens a conversation to practice, the last part of a course.",
        message: "Practice it",
      }),
      title: null,
    };
  }

  return waitsFor.length > 0
    ? {
        href: getFinishPath(company, givenId),
        label: t({
          description: "A button. Opens a course's page, which says what's left of it.",
          message: "What’s left",
        }),
        title: null,
      }
    : null;
}
