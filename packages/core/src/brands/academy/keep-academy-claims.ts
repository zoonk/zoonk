import { type AcademyLineVerdict } from "@zoonk/ai/tasks/brands/check-academy-lines";
import {
  type BrandAcademy,
  type BrandAcademyCourse,
} from "@zoonk/ai/tasks/brands/write-brand-academy";
import { holdsPassage } from "../pages/brand-page-claims";
import { type AcademyPlan } from "./academy-plan";

type Source = { sourceId: string; text: string };

export type ClaimedCourse = Omit<BrandAcademyCourse, "lessons"> & { lessons: AcademyPlan };

type ClaimedGroup<Group extends { courses: BrandAcademyCourse[] }> = Omit<Group, "courses"> & {
  courses: ClaimedCourse[];
};

export type ClaimedAcademy = Omit<BrandAcademy, "howTo" | "shelves"> & {
  howTo: ClaimedGroup<BrandAcademy["howTo"][number]>[];
  shelves: ClaimedGroup<BrandAcademy["shelves"][number]>[];
};

/** A product's step nobody published stays a lesson, without what it claimed. */
function keepPart({
  does,
  sources,
}: {
  does: BrandAcademyCourse["lessons"][number]["does"];
  sources: readonly Source[];
}) {
  const source = does && sources.find(({ text }) => holdsPassage(text, does.quote));
  return source ? { ...does, sourceId: source.sourceId } : null;
}

/**
 * The writer's draft with only the product steps the company published, each with the page or file
 * that says so.
 */
export function keepAcademyClaims({
  academy,
  sources,
}: {
  academy: BrandAcademy;
  sources: readonly Source[];
}): ClaimedAcademy {
  const claim = (course: BrandAcademyCourse): ClaimedCourse => ({
    ...course,
    lessons: course.lessons.map(({ does, title }) => ({
      does: keepPart({ does, sources }),
      title,
    })),
  });

  return {
    ...academy,
    howTo: academy.howTo.map((group) => ({
      ...group,
      courses: group.courses.map((course) => claim(course)),
    })),
    shelves: academy.shelves.map((group) => ({
      ...group,
      courses: group.courses.map((course) => claim(course)),
    })),
  };
}

/**
 * The courses whose title and line passed their check, in the corrected words where they needed
 * them. `verdicts` are numbered from 1, in the order the courses were sent; one without a verdict
 * was never checked, so it isn't shown.
 */
export function keepCheckedCourses<Course extends ClaimedCourse>({
  courses,
  verdicts,
}: {
  courses: readonly Course[];
  verdicts: readonly AcademyLineVerdict[];
}): Course[] {
  const byNumber = new Map(verdicts.map((verdict) => [verdict.number, verdict]));

  return courses.flatMap((course, index) => {
    const verdict = byNumber.get(index + 1);

    if (!verdict || verdict.verdict === "drop") {
      return [];
    }

    const line = verdict.verdict === "fix" && verdict.line ? verdict.line : course.line;
    return [{ ...course, line }];
  });
}
