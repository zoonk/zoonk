import { describe, expect, it } from "vitest";
import { SEED_LANGUAGES, localizeObject } from "../../../../../db/src/seed/_utils/localize";
import { COMPANY_COURSES } from "../../../../../db/src/seed/company/company-lessons";
import { enemCourse } from "../../../../../db/src/seed/library/enem/enem-course";
import { censoLiteracyTable } from "../../../../../db/src/seed/library/enem/enem-data-tables";
import { englishCourse } from "../../../../../db/src/seed/library/english/english-course";
import { kanbanCourse } from "../../../../../db/src/seed/library/kanban-course";
import { physicsCourse } from "../../../../../db/src/seed/library/physics/physics-course";
import { ratiosCourse } from "../../../../../db/src/seed/library/ratios-course";
import { serbianCourse } from "../../../../../db/src/seed/library/serbian/serbian-course";
import { stockMarketCourse } from "../../../../../db/src/seed/library/stock-market/stock-market-course";
import { checkDrawnActivityData } from "../../activities/activity-data";
import { describeContentIssues, safeParseStepContent } from "./step-contract";

const courses = [
  enemCourse,
  englishCourse,
  kanbanCourse,
  physicsCourse,
  ratiosCourse,
  serbianCourse,
  stockMarketCourse,
];

const seededSteps = courses.flatMap((course) =>
  [...course.chapters.flatMap((chapter) => chapter.lessons), ...(course.explanations ?? [])]
    .flatMap((lesson) => (lesson.steps ?? []).map((step, position) => ({ lesson, position, step })))
    .flatMap(({ lesson, position, step }) =>
      course.languages.map((language) => ({
        content: localizeObject(step.content, language),
        kind: step.kind,
        name: `${course.key}/${lesson.key} step ${String(position)} (${language})`,
      })),
    ),
);

const companySteps = COMPANY_COURSES.flatMap(({ chapters, key }) =>
  chapters
    .flatMap(({ lessons }) => lessons)
    .flatMap((lesson) => ("screens" in lesson ? [lesson] : []))
    .flatMap(({ screens }) =>
      screens.flatMap(({ alt, content, kind = "explanation" as const }, position) =>
        SEED_LANGUAGES.map((language) => ({
          content: {
            ...localizeObject(content, language),
            ...(alt && { image: { alt: alt.in(language), prompt: alt.in(language) } }),
          },
          kind,
          name: `${key} screen ${String(position)} (${language})`,
        })),
      ),
    ),
);

describe("seeded lesson steps", () => {
  it("follow the step contract, which the player needs to show them", () => {
    const issues = [...seededSteps, ...companySteps].flatMap(({ content, kind, name }) => {
      const result = safeParseStepContent(kind, content);
      return result.success ? [] : [`${name}: ${describeContentIssues(result.error).join("; ")}`];
    });

    expect(seededSteps.length).toBeGreaterThan(0);
    expect(issues).toStrictEqual([]);
  });

  it("credit only confirmed lesson cells for seeded activity values", () => {
    const issues = seededSteps
      .filter(({ kind }) => kind === "activity")
      .flatMap(({ content, name }) =>
        checkDrawnActivityData({
          content,
          tables: name.startsWith("enem/reading-charts ") ? [censoLiteracyTable] : [],
        }).map((problem) => `${name}: ${problem}`),
      );

    expect(issues).toStrictEqual([]);
  });
});
