import { type AcademyLineVerdict } from "@zoonk/ai/tasks/brands/check-academy-lines";
import {
  type BrandAcademy,
  type BrandAcademyCourse,
} from "@zoonk/ai/tasks/brands/write-brand-academy";
import { holdsPassage } from "../pages/brand-page-claims";

/** A product's step whose quote isn't on the site stays a lesson, without what it claimed. */
function keepQuotedParts({
  course,
  pages,
}: {
  course: BrandAcademyCourse;
  pages: string;
}): BrandAcademyCourse {
  return {
    ...course,
    lessons: course.lessons.map(({ does, title }) => ({
      does: does && holdsPassage(pages, does.quote) ? does : null,
      title,
    })),
  };
}

export function listAcademyCourses({
  howTo,
  shelves,
}: Pick<BrandAcademy, "howTo" | "shelves">): BrandAcademyCourse[] {
  return [...shelves, ...howTo].flatMap(({ courses }) => courses);
}

/**
 * What of the writer's draft can be shown: every product step is on the company's website, and every
 * line passed the check, in its corrected words where it needed them. `verdicts` are numbered as
 * `listAcademyCourses` lists the courses.
 */
export function keepAcademyClaims({
  academy,
  pages,
  verdicts,
}: {
  academy: BrandAcademy;
  pages: string;
  verdicts: readonly AcademyLineVerdict[];
}): BrandAcademy {
  const drafted = listAcademyCourses(academy);
  const byNumber = new Map(verdicts.map((verdict) => [verdict.number, verdict]));

  const settle = (course: BrandAcademyCourse): BrandAcademyCourse[] => {
    const verdict = byNumber.get(drafted.indexOf(course) + 1);

    if (!verdict || verdict.verdict === "drop") {
      return [];
    }

    const line = verdict.verdict === "fix" && verdict.line ? verdict.line : course.line;
    return [keepQuotedParts({ course: { ...course, line }, pages })];
  };

  return {
    ...academy,
    howTo: academy.howTo
      .map((group) => ({ ...group, courses: group.courses.flatMap((course) => settle(course)) }))
      .filter(({ courses }) => courses.length > 0),
    shelves: academy.shelves
      .map((shelf) => ({ ...shelf, courses: shelf.courses.flatMap((course) => settle(course)) }))
      .filter(({ courses }) => courses.length > 0),
  };
}
