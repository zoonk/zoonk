import { randomUUID } from "node:crypto";
import { generateCourseOutline } from "@zoonk/ai/tasks/curriculum/course-outline";
import { decideLibraryIdentity } from "@zoonk/ai/tasks/identity/library-identity-decision";
import { generateSearchTerms } from "@zoonk/ai/tasks/identity/library-search-terms";
import {
  type ReleaseComparison,
  compareReleaseLessons,
} from "@zoonk/ai/tasks/products/compare-release-lessons";
import { type Course, countRows, found, prisma } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import {
  courseChapterFixture,
  libraryChapterFixture,
} from "@zoonk/testing/fixtures/library-chapters";
import {
  chapterLessonFixture,
  libraryLessonFixture,
} from "@zoonk/testing/fixtures/library-lessons";
import {
  brandFixture,
  productFixture,
  productReleaseFixture,
} from "@zoonk/testing/fixtures/products";
import { sourceFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { NoObjectGeneratedError } from "ai";
import { assert, beforeEach, describe, expect, it, vi } from "vitest";
import { taskResult } from "../_test-utils/recorded-outputs";
import { getStartMock } from "../_test-utils/start-mock";
import { flaggedContentWorkflow } from "../review-flags/flagged-content-workflow";
import { courseReleaseWorkflow } from "./course-release-workflow";

const UNCHANGED: ReleaseComparison = { changed: [], whatsNew: null };

const WHATS_NEW = {
  level: "beginner" as const,
  offer: "Learn the new export panel in version 2.",
  skills: [{ description: "Export a file from the new panel.", name: "Export from the panel" }],
  title: "What's new in Test Product 2",
};

async function productCourse({ pinned = false }: { pinned?: boolean } = {}) {
  const brand = await brandFixture();
  const page = await sourceFixture({ extractedText: "Version 2 moves export to a panel." });

  const product = await productFixture({
    name: "Test Product",
    organizationId: brand.id,
    releasesHash: page.contentHash,
    releasesSourceId: page.id,
  });

  const releases = await Promise.all(
    ["2024-01-10", "2025-01-10", "2026-01-10"].map((date, index) =>
      productReleaseFixture({
        name: `Test Product ${index + 1}`,
        productId: product.id,
        releasedAt: new Date(date),
      }),
    ),
  );

  const course = await courseFixture({
    isPinned: pinned,
    organizationId: brand.id,
    productId: product.id,
    productReleaseId: releases[0]?.id ?? null,
  });

  return { course, page, releases };
}

async function follow(courseId: string) {
  const user = await userFixture();
  return goalFixture({ primaryCourseId: courseId, userId: user.id });
}

async function homedLessons({ id, organizationId }: Course, count: number) {
  const chapter = await libraryChapterFixture({ homeCourseId: id, organizationId });

  return Promise.all(
    Array.from({ length: count }, () =>
      libraryLessonFixture({
        contentStatus: "completed",
        homeChapterId: chapter.id,
        organizationId,
      }),
    ),
  );
}

function exportOutline() {
  return taskResult({
    chapters: [
      {
        description: "The new export panel.",
        lessons: [
          {
            canDo: "Export from the panel",
            description: "Where export lives now.",
            estimatedMinutes: 3,
            skills: ["Export from the panel"],
            title: `Export panel ${randomUUID()}`,
          },
        ],
        objectives: ["Export from the panel"],
        skillKeys: [],
        title: "Another title",
        tools: [],
      },
    ],
  });
}

const REFUSAL = new NoObjectGeneratedError({
  finishReason: "content-filter",
  response: {} as never,
  text: "",
  usage: {} as never,
});

function compareWith(...comparisons: ReleaseComparison[]) {
  comparisons.reduce(
    (mock, comparison) => mock.mockResolvedValueOnce(taskResult(comparison) as never),
    vi.mocked(compareReleaseLessons),
  );
}

describe(courseReleaseWorkflow, () => {
  beforeEach(() => {
    vi.mocked(decideLibraryIdentity).mockResolvedValue({ match: null, verdicts: [] });

    vi.mocked(generateSearchTerms).mockImplementation(
      async ({ subjects }) =>
        taskResult({ subjects: subjects.map(() => ({ terms: [`zq${randomUUID()}`] })) }) as never,
    );
  });

  it("saves the What's new chapter and its lessons without asking a model who they are", async () => {
    const { course } = await productCourse();
    await follow(course.id);
    compareWith({ changed: [], whatsNew: WHATS_NEW }, UNCHANGED);
    vi.mocked(generateCourseOutline).mockImplementation(async () => exportOutline() as never);

    await courseReleaseWorkflow({ courseId: course.id });

    expect(generateSearchTerms).not.toHaveBeenCalled();
    expect(decideLibraryIdentity).not.toHaveBeenCalled();

    const taught = await prisma.orm.public.LessonSkill.where((entry) =>
      entry.lesson.some((lesson) =>
        lesson.chapters.some((placement) =>
          placement.chapter.some((chapter) => chapter.courses.some({ courseId: course.id })),
        ),
      ),
    )
      .include("skill")
      .all();

    expect(taught.map(({ skill }) => skill.name)).toContain(WHATS_NEW.skills[0]?.name);
  });

  it("compares the lessons of a course that taught no release, with no What's new chapter", async () => {
    const { course, releases } = await productCourse();

    await found(
      prisma.orm.public.Course.where({ id: course.id }).updateAll({ productReleaseId: null }),
    );

    await follow(course.id);
    await homedLessons(course, 1);
    compareWith({ changed: [{ change: "Moved.", lesson: 1 }], whatsNew: WHATS_NEW });

    await expect(courseReleaseWorkflow({ courseId: course.id })).resolves.toStrictEqual({
      releasesApplied: 1,
      status: "current",
    });

    expect(vi.mocked(compareReleaseLessons).mock.calls[0]?.[0].from).toBeNull();
    expect(generateCourseOutline).not.toHaveBeenCalled();

    await expect(
      countRows(
        prisma.orm.public.ContentReviewFlag.where((contentReviewFlag) =>
          contentReviewFlag.lesson.some((lesson) =>
            lesson.homeChapter.some((homeChapter) => homeChapter.homeCourseId.eq(course.id)),
          ),
        ),
      ),
    ).resolves.toBe(1);

    await expect(
      prisma.orm.public.Course.where({ id: course.id }).firstOrThrow(),
    ).resolves.toMatchObject({ productReleaseId: releases[2]?.id });
  });

  it("asks a subscribed company before its course or any lesson changes, and only once", async () => {
    const { course, releases } = await productCourse();
    const organizationId = course.organizationId ?? "";
    await follow(course.id);

    const [lesson] = await homedLessons(course, 1);
    assert(lesson);

    await Promise.all([
      prisma.orm.public.BrandSite.create({
        claimedAt: new Date(),
        organizationId,
        previewKey: randomUUID(),
        state: "ready",
      }),
      prisma.orm.public.Subscription.create({
        plan: "company",
        referenceId: organizationId,
        status: "active",
      }),
      found(prisma.orm.public.Lesson.where({ id: lesson.id }).updateAll({ organizationId })),
    ]);

    const chapter = await prisma.orm.public.Chapter.where({
      homeCourseId: course.id,
    }).firstOrThrow();

    await Promise.all([
      courseChapterFixture({ chapterId: chapter.id, courseId: course.id }),
      chapterLessonFixture({ chapterId: chapter.id, lessonId: lesson?.id ?? "" }),
    ]);

    compareWith({ changed: [{ change: "Export moved.", lesson: 1 }], whatsNew: null });
    const waiting = { releasesApplied: 0, status: "awaitingApproval" };

    await expect(courseReleaseWorkflow({ courseId: course.id })).resolves.toStrictEqual(waiting);
    await expect(courseReleaseWorkflow({ courseId: course.id })).resolves.toStrictEqual(waiting);
    expect(compareReleaseLessons).toHaveBeenCalledOnce();

    await expect(
      prisma.orm.public.Course.where({ id: course.id }).firstOrThrow(),
    ).resolves.toMatchObject({ productReleaseId: releases[0]?.id });

    await expect(
      prisma.orm.public.ContentFix.where({ organizationId })
        .orderBy((row) => row.id.asc())
        .select("status", "unit")
        .all(),
    ).resolves.toStrictEqual([
      { status: "proposed", unit: "course" },
      { status: "proposed", unit: "lesson" },
    ]);
  });

  it("applies each release in turn until the course teaches the current one", async () => {
    const { course, releases } = await productCourse();
    await follow(course.id);
    compareWith(UNCHANGED, UNCHANGED);

    await expect(courseReleaseWorkflow({ courseId: course.id })).resolves.toStrictEqual({
      releasesApplied: 2,
      status: "current",
    });

    expect(vi.mocked(compareReleaseLessons).mock.calls.map(([params]) => params.to)).toStrictEqual([
      "Test Product 2",
      "Test Product 3",
    ]);

    await expect(
      prisma.orm.public.Course.where({ id: course.id }).firstOrThrow(),
    ).resolves.toMatchObject({ productReleaseId: releases[2]?.id });
  });

  it("rewrites the changed lessons ten per run, adds the chapter, and waits for the rewrites before the next release", async () => {
    const { course, releases } = await productCourse();
    await follow(course.id);
    const lessons = await homedLessons(course, 12);

    compareWith({
      changed: lessons.slice(0, 11).map((_, index) => ({ change: "Moved.", lesson: index + 1 })),
      whatsNew: WHATS_NEW,
    });

    vi.mocked(generateCourseOutline).mockImplementation(async () => exportOutline() as never);

    await expect(courseReleaseWorkflow({ courseId: course.id })).resolves.toStrictEqual({
      releasesApplied: 1,
      status: "rewriting",
    });

    const rewrites = getStartMock()
      .mock.calls.filter(([workflow]) => workflow === flaggedContentWorkflow)
      .map(([, args]) => (args as [{ flagIds: string[] }])[0].flagIds.length);

    expect(rewrites).toStrictEqual([10, 1]);

    const chapters = await prisma.orm.public.CourseChapter.where({ courseId: course.id })
      .include("chapter")
      .all();

    expect(chapters.map((placement) => placement.chapter.title)).toStrictEqual([WHATS_NEW.title]);

    await expect(
      prisma.orm.public.Course.where({ id: course.id }).firstOrThrow(),
    ).resolves.toMatchObject({ productReleaseId: releases[1]?.id });
  });

  it.each<[string, () => void]>([
    ["refuses", () => vi.mocked(generateCourseOutline).mockRejectedValue(REFUSAL)],
    [
      "outlines no chapter",
      () =>
        vi.mocked(generateCourseOutline).mockResolvedValue(taskResult({ chapters: [] }) as never),
    ],
  ])(
    "moves the course without a What's new chapter when the model %s, and doesn't pay for it again",
    async (_, outline) => {
      const { course, releases } = await productCourse();
      await follow(course.id);
      compareWith({ changed: [], whatsNew: WHATS_NEW }, UNCHANGED);
      outline();

      const current = { releasesApplied: 2, status: "current" };
      const run = () => courseReleaseWorkflow({ courseId: course.id });

      await expect(run()).resolves.toStrictEqual(current);
      await expect(run()).resolves.toStrictEqual({ ...current, releasesApplied: 0 });

      expect(compareReleaseLessons).toHaveBeenCalledTimes(2);
      expect(generateCourseOutline).toHaveBeenCalledOnce();

      await expect(
        countRows(prisma.orm.public.CourseChapter.where({ courseId: course.id })),
      ).resolves.toBe(0);

      await expect(
        prisma.orm.public.Course.where({ id: course.id }).firstOrThrow(),
      ).resolves.toMatchObject({ productReleaseId: releases[2]?.id });
    },
  );

  it("leaves the course behind, to try again, when its What's new chapter fails for a reason a later run can fix", async () => {
    const { course, releases } = await productCourse();
    await follow(course.id);
    compareWith({ changed: [], whatsNew: WHATS_NEW });
    vi.mocked(generateCourseOutline).mockRejectedValue(new Error("Model unavailable"));

    await expect(courseReleaseWorkflow({ courseId: course.id })).rejects.toThrow(
      "Model unavailable",
    );

    await expect(
      prisma.orm.public.Course.where({ id: course.id }).firstOrThrow(),
    ).resolves.toMatchObject({ productReleaseId: releases[0]?.id });
  });

  it("keeps the chapter an earlier run saved, instead of writing a second one, when that run failed before the move", async () => {
    const { course, releases } = await productCourse();
    await follow(course.id);
    vi.mocked(generateCourseOutline).mockImplementation(async () => exportOutline() as never);
    compareWith({ changed: [], whatsNew: WHATS_NEW }, UNCHANGED);
    await courseReleaseWorkflow({ courseId: course.id });

    await found(
      prisma.orm.public.Course.where({ id: course.id }).updateAll({
        productReleaseId: releases[0]?.id ?? null,
      }),
    );

    compareWith(
      {
        changed: [],
        whatsNew: {
          ...WHATS_NEW,
          level: "advanced",
          skills: [...WHATS_NEW.skills, { description: "Share a link.", name: "Share a link" }],
        },
      },
      UNCHANGED,
    );

    await courseReleaseWorkflow({ courseId: course.id });

    expect(generateCourseOutline).toHaveBeenCalledOnce();

    await expect(
      countRows(prisma.orm.public.CourseChapter.where({ courseId: course.id })),
    ).resolves.toBe(1);
  });

  it("leaves a pinned or unfollowed course alone, without comparing", async () => {
    const [pinned, unfollowed] = await Promise.all([
      productCourse({ pinned: true }),
      productCourse(),
    ]);

    await follow(pinned.course.id);

    await expect(courseReleaseWorkflow({ courseId: pinned.course.id })).resolves.toStrictEqual({
      releasesApplied: 0,
      status: "notMain",
    });

    await expect(courseReleaseWorkflow({ courseId: unfollowed.course.id })).resolves.toStrictEqual({
      releasesApplied: 0,
      status: "unfollowed",
    });

    expect(compareReleaseLessons).not.toHaveBeenCalled();
  });

  it("compares again once the release notes change", async () => {
    const { course, page } = await productCourse();
    await follow(course.id);
    vi.mocked(compareReleaseLessons).mockRejectedValueOnce(REFUSAL);
    await courseReleaseWorkflow({ courseId: course.id });

    await found(
      prisma.orm.public.Source.where({ id: page.id }).updateAll({
        contentHash: randomUUID(),
        extractedText: "Version 2 moves export to a menu.",
      }),
    );

    compareWith(UNCHANGED, UNCHANGED);

    await expect(courseReleaseWorkflow({ courseId: course.id })).resolves.toStrictEqual({
      releasesApplied: 2,
      status: "current",
    });
  });
});
