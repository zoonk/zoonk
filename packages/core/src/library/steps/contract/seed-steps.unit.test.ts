import { describe, expect, it } from "vitest";
import { localizeObject } from "../../../../../db/src/prisma/seed/_utils/localize";
import { enemCourse } from "../../../../../db/src/prisma/seed/library/enem/enem-course";
import { censoLiteracyTable } from "../../../../../db/src/prisma/seed/library/enem/enem-data-tables";
import { englishCourse } from "../../../../../db/src/prisma/seed/library/english/english-course";
import { kanbanCourse } from "../../../../../db/src/prisma/seed/library/kanban-course";
import { physicsCourse } from "../../../../../db/src/prisma/seed/library/physics/physics-course";
import { ratiosCourse } from "../../../../../db/src/prisma/seed/library/ratios-course";
import { serbianCourse } from "../../../../../db/src/prisma/seed/library/serbian/serbian-course";
import { stockMarketCourse } from "../../../../../db/src/prisma/seed/library/stock-market/stock-market-course";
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

describe("seeded lesson steps", () => {
  it("follow the step contract, which the player needs to show them", () => {
    const issues = seededSteps.flatMap(({ content, kind, name }) => {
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
