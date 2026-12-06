import { describe, expect, it } from "vitest";
import { localizeObject } from "../../../../../db/src/prisma/seed/_utils/localize";
import { itemLessonKeys } from "../../../../../db/src/prisma/seed/learners/plan-graph";
import { listSeedPersonas } from "../../../../../db/src/prisma/seed/learners/seed-personas";
import { enemCourse } from "../../../../../db/src/prisma/seed/library/enem/enem-course";
import { englishCourse } from "../../../../../db/src/prisma/seed/library/english/english-course";
import { physicsCourse } from "../../../../../db/src/prisma/seed/library/physics/physics-course";
import { stockMarketCourse } from "../../../../../db/src/prisma/seed/library/stock-market/stock-market-course";
import { checkDrawnActivityData } from "../../activities/activity-data";
import { describeContentIssues, safeParseStepContent } from "./step-contract";

const courses = [enemCourse, englishCourse, physicsCourse, stockMarketCourse];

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
  it("give every lesson finished in a persona's plan screens to replay", () => {
    const missing = listSeedPersonas({ now: new Date("2026-10-16") }).flatMap(({ goal }) => {
      const lessons = [
        ...goal.course.chapters.flatMap((chapter) => chapter.lessons),
        ...(goal.course.explanations ?? []),
      ];

      return goal.plan.items
        .filter((item) => item.status === "done")
        .flatMap((item) => itemLessonKeys(goal.course, item))
        .filter((key) => !lessons.find((lesson) => lesson.key === key)?.steps?.length);
    });

    expect(missing).toStrictEqual([]);
  });

  it("follow the step contract, which the player needs to show them", () => {
    const issues = seededSteps.flatMap(({ content, kind, name }) => {
      const result = safeParseStepContent(kind, content);
      return result.success ? [] : [`${name}: ${describeContentIssues(result.error).join("; ")}`];
    });

    expect(seededSteps.length).toBeGreaterThan(0);
    expect(issues).toStrictEqual([]);
  });

  it("never credit an official table for seeded activity values", () => {
    const issues = seededSteps
      .filter(({ kind }) => kind === "activity")
      .flatMap(({ content, name }) =>
        checkDrawnActivityData({ content, tables: [] }).map((problem) => `${name}: ${problem}`),
      );

    expect(issues).toStrictEqual([]);
  });

  it("open on a scene to read, never on a guess", () => {
    const openings = courses.flatMap((course) =>
      course.chapters
        .flatMap((chapter) => chapter.lessons)
        .flatMap((lesson) => {
          const [first] = lesson.steps ?? [];
          const variant = first?.kind === "hook" ? first.content.variant : "none";
          return variant === "guess" ? [`${course.key}/${lesson.key}`] : [];
        }),
    );

    expect(openings).toStrictEqual([]);
  });
});
