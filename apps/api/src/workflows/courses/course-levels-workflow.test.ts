import { generateCourseOutline } from "@zoonk/ai/tasks/curriculum/course-outline";
import { decideLibraryIdentity } from "@zoonk/ai/tasks/identity/library-identity-decision";
import { generateSearchTerms } from "@zoonk/ai/tasks/identity/library-search-terms";
import { claimNextCourseLevel } from "@zoonk/core/library/curriculum/owed-course-levels";
import * as lessonSkills from "@zoonk/core/library/curriculum/resolve-lesson-skills";
import { type CourseOutline } from "@zoonk/core/library/curriculum/save-outline-chapter";
import { db } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import {
  courseChapterFixture,
  libraryChapterFixture,
} from "@zoonk/testing/fixtures/library-chapters";
import { aiOrganizationFixture } from "@zoonk/testing/fixtures/orgs";
import { taskResult } from "@zoonk/testing/task-result";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getRun } from "workflow/api";
import { recordedOutput } from "../_test-utils/recorded-outputs";
import { getStartMock } from "../_test-utils/start-mock";
import { type CourseOutlineInput } from "./course-outline-run";
import { courseLevelsWorkflow, courseOutlineWorkflow } from "./course-outline-workflow";

const recorded = recordedOutput<CourseOutline>("course-outline");

function runOutlinesInline() {
  const runs = new Map<string, "completed" | "failed">();

  getStartMock().mockImplementation(async (workflow, args) => {
    const runId = crypto.randomUUID();

    if (workflow === courseOutlineWorkflow) {
      const [input] = args as [CourseOutlineInput];

      runs.set(
        runId,
        await courseOutlineWorkflow(input).then(
          () => "completed" as const,
          () => "failed" as const,
        ),
      );
    }

    return { runId } as never;
  });

  vi.mocked(getRun).mockImplementation(
    (runId) =>
      ({
        exists: Promise.resolve(true),
        returnValue: Promise.resolve({ status: "written" }),
        status: Promise.resolve(runs.get(runId) ?? "completed"),
      }) as never,
  );
}

async function courseWithIntermediate() {
  const { id: organizationId } = await aiOrganizationFixture();
  const course = await courseFixture({ organizationId, outlineStatus: "completed" });

  await Promise.all(
    Array.from({ length: 5 }, async (_, position) => {
      const chapter = await libraryChapterFixture({ level: "intermediate" });

      return courseChapterFixture({
        chapterId: chapter.id,
        courseId: course.id,
        level: "intermediate",
        position,
      });
    }),
  );

  return course;
}

function listAsked() {
  return vi
    .mocked(generateCourseOutline)
    .mock.calls.map(([{ level, otherLevelChapters, serviceTier }]) => ({
      level,
      others: otherLevelChapters?.length,
      serviceTier,
    }));
}

describe(courseLevelsWorkflow, () => {
  beforeEach(() => {
    runOutlinesInline();

    vi.mocked(generateSearchTerms).mockImplementation(async ({ subjects }) =>
      taskResult({ subjects: subjects.map(() => ({ terms: [crypto.randomUUID()] })) }),
    );

    vi.mocked(decideLibraryIdentity).mockResolvedValue({ match: null, verdicts: [] });

    vi.mocked(generateCourseOutline).mockImplementation(async ({ level }) =>
      taskResult({
        ...recorded,
        chapters: Array.from({ length: 5 }, (_, index) => ({
          ...recorded.chapters[0]!,
          title: `${level} ${index} ${crypto.randomUUID()}`,
        })),
      }),
    );
  });

  it("writes the levels a course misses in order, each seeing the chapters before it, and then stops", async () => {
    const course = await courseWithIntermediate();

    await courseLevelsWorkflow({ courseId: course.id });
    await courseLevelsWorkflow({ courseId: course.id });

    expect(listAsked()).toStrictEqual([
      { level: "beginner", others: 5, serviceTier: "flex" },
      { level: "advanced", others: 10, serviceTier: "flex" },
    ]);

    await expect(
      db.query.courseChapters.findMany({ where: { courseId: course.id } }),
    ).resolves.toHaveLength(15);
  });

  it("stops at a level that fails instead of paying for it again and again", async () => {
    vi.mocked(generateCourseOutline).mockRejectedValue(new Error("No model answered"));
    const course = await courseWithIntermediate();

    await courseLevelsWorkflow({ courseId: course.id });

    expect(listAsked()).toHaveLength(1);
  });

  it("writes a level again when its chapters' lessons couldn't be saved, leaving no empty chapter", async () => {
    const course = await courseWithIntermediate();

    vi.spyOn(lessonSkills, "storeScopeLessons").mockRejectedValue(
      new Error("Database unavailable"),
    );

    await courseLevelsWorkflow({ courseId: course.id });

    await expect(
      db.query.courseChapters.findMany({ where: { courseId: course.id } }),
    ).resolves.toHaveLength(5);

    await expect(claimNextCourseLevel(course.id)).resolves.toMatchObject({
      bands: [{ level: "beginner" }],
    });
  });
});
