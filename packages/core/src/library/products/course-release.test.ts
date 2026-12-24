import { randomUUID } from "node:crypto";
import { countRows, found, prisma, queryRows, sql } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { libraryChapterFixture } from "@zoonk/testing/fixtures/library-chapters";
import { libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { libraryStepFixture } from "@zoonk/testing/fixtures/library-steps";
import {
  brandFixture,
  productFixture,
  productReleaseFixture,
} from "@zoonk/testing/fixtures/products";
import {
  sourceChangeNoticeFixture,
  sourceFixture,
  unnoticedSourceChangeFixture,
} from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { assert, describe, expect, it, vi } from "vitest";
import { holdLessonLock, waitForBlockedStatement } from "../../_test-utils/learner-lock";
import { claimLibraryGeneration } from "../claims/generation-claim";
import { completeLessonContent } from "../generation/lesson-generation-state";
import { saveLessonContent } from "../lessons/_utils/save-lesson-content";
import * as notices from "../sources/content-review-flags";
import { recordSourceChangeNotice } from "../sources/source-change-notices";
import { listCoursesBehind, loadCourseRelease } from "./course-release";
import {
  advanceCourseRelease,
  loadReleaseComparison,
  recordUncomparableRelease,
} from "./release-advance";
import { type ReleaseComparisonResult } from "./release-comparison";
import { saveWhatsNewSkills } from "./whats-new-chapter";

const NOW = new Date("2026-11-06T12:00:00Z");

async function loadComparisonInput(input: Parameters<typeof loadReleaseComparison>[0]) {
  const loaded = await loadReleaseComparison(input);

  if (loaded.status !== "ready") {
    throw new Error(`The comparison is ${loaded.status}.`);
  }

  return loaded.input;
}

async function productWithReleases() {
  const brand = await brandFixture();
  const page = await sourceFixture({ extractedText: "Version 2 renames the export menu." });

  const product = await productFixture({
    organizationId: brand.id,
    releasesHash: page.contentHash,
    releasesSourceId: page.id,
  });

  const [first, second] = await Promise.all([
    productReleaseFixture({
      name: "Test Product 1",
      productId: product.id,
      releasedAt: new Date("2025-01-10"),
    }),
    productReleaseFixture({
      name: "Test Product 2",
      productId: product.id,
      releasedAt: new Date("2026-01-10"),
    }),
  ]);

  return { brand, first, page, product, second };
}

async function mainCourse({ pinned = false }: { pinned?: boolean } = {}) {
  const setup = await productWithReleases();

  const course = await courseFixture({
    isPinned: pinned,
    organizationId: setup.brand.id,
    productId: setup.product.id,
    productReleaseId: setup.first.id,
  });

  return { ...setup, course };
}

async function follow(courseId: string, how: "primary" | "graph" = "primary") {
  const user = await userFixture();

  if (how === "primary") {
    return goalFixture({ primaryCourseId: courseId, userId: user.id });
  }

  const goal = await goalFixture({ userId: user.id });

  await planFixture({
    goalId: goal.id,
    graph: {
      skills: [{ courseIds: [courseId], lessons: 1, name: "Export", round: 0, skillId: "s1" }],
    },
  });

  return goal;
}

async function homedLessons(courseId: string, count: number) {
  const chapter = await libraryChapterFixture({ homeCourseId: courseId });

  return Promise.all(
    Array.from({ length: count }, () =>
      libraryLessonFixture({
        contentStatus: "completed",
        homeChapterId: chapter.id,
        specStatus: "completed",
      }),
    ),
  );
}

function comparison(
  page: { contentHash: string; id: string },
  attrs: Partial<ReleaseComparisonResult> = {},
): ReleaseComparisonResult {
  return {
    changes: [],
    keptLessonIds: [],
    page: { contentHash: page.contentHash, sourceId: page.id },
    provenance: {
      generatedAt: NOW.toISOString(),
      model: "google/gemini-3.8-flash",
      promptVersion: "v1",
      runId: randomUUID(),
    },
    release: "Test Product 2",
    whatsNew: null,
    ...attrs,
  };
}

describe(listCoursesBehind, () => {
  it("lists a product's main courses behind its current release that a learner follows", async () => {
    const [byPrimary, byGraph, unfollowed, pinned, current] = await Promise.all([
      mainCourse(),
      mainCourse(),
      mainCourse(),
      mainCourse({ pinned: true }),
      mainCourse(),
    ]);

    await found(
      prisma.orm.public.Course.where({ id: current.course.id }).updateAll({
        productReleaseId: current.second.id,
      }),
    );

    await Promise.all([
      follow(byPrimary.course.id),
      follow(byGraph.course.id, "graph"),
      follow(pinned.course.id),
      follow(current.course.id),
    ]);

    const listed = await Promise.all(
      [byPrimary, byGraph, unfollowed, pinned, current].map(({ product }) =>
        listCoursesBehind({ productId: product.id }),
      ),
    );

    expect(listed).toStrictEqual([[byPrimary.course.id], [byGraph.course.id], [], [], []]);
  });
});

describe(loadCourseRelease, () => {
  it("waits while a lesson its last move flagged is still being rewritten, not on a rewrite that failed days ago", async () => {
    const { course, page, second } = await mainCourse();
    await follow(course.id);

    await expect(loadCourseRelease({ courseId: course.id })).resolves.toStrictEqual({
      asks: null,
      fromReleaseId: course.productReleaseId,
      pageSourceIds: [page.id],
      status: "behind",
      toReleaseId: second.id,
    });

    const [lesson] = await homedLessons(course.id, 1);
    const notice = await sourceChangeNoticeFixture({ sourceId: page.id });
    await prisma.orm.public.ContentReviewFlag.create({ lessonId: lesson?.id, noticeId: notice.id });

    await expect(loadCourseRelease({ courseId: course.id })).resolves.toStrictEqual({
      status: "rewriting",
    });

    const days = 3;

    await expect(
      loadCourseRelease({ courseId: course.id, now: new Date(Date.now() + days * 86_400_000) }),
    ).resolves.toMatchObject({ status: "behind" });
  });

  it("moves one release at a time, never to an announced or undated release and never back", async () => {
    const brand = await brandFixture();
    const product = await productFixture({ organizationId: brand.id });

    const [first, second, current, announced, undated] = await Promise.all(
      ["2024-05-01", "2025-05-01", "2026-05-01", "2099-05-01", null].map((date) =>
        productReleaseFixture({ productId: product.id, releasedAt: date ? new Date(date) : null }),
      ),
    );

    const teaching = [null, first, second, current, announced, undated];

    const states = await Promise.all(
      teaching.map(async (release) => {
        const course = await courseFixture({
          organizationId: brand.id,
          productId: product.id,
          productReleaseId: release?.id ?? null,
        });

        await follow(course.id);
        const state = await loadCourseRelease({ courseId: course.id });
        return state.status === "behind" ? state.toReleaseId : state.status;
      }),
    );

    expect(states).toStrictEqual([
      current?.id,
      second?.id,
      current?.id,
      "current",
      "current",
      current?.id,
    ]);
  });

  it("leaves pinned and unfollowed courses alone", async () => {
    const [pinned, unfollowed] = await Promise.all([mainCourse({ pinned: true }), mainCourse()]);
    await follow(pinned.course.id);

    await expect(loadCourseRelease({ courseId: pinned.course.id })).resolves.toStrictEqual({
      status: "notMain",
    });

    await expect(loadCourseRelease({ courseId: unfollowed.course.id })).resolves.toStrictEqual({
      status: "unfollowed",
    });
  });
});

describe(advanceCourseRelease, () => {
  it("moves the course and flags only the lessons the release changed, for a new plan", async () => {
    const { course, first, page, second } = await mainCourse();
    const [changed, kept] = await homedLessons(course.id, 2);
    const state = { courseId: course.id, fromReleaseId: first.id, toReleaseId: second.id };

    const advance = await advanceCourseRelease({
      ...state,
      comparison: comparison(page, { keptLessonIds: [kept?.id ?? ""] }),
    });

    const flags = await prisma.orm.public.ContentReviewFlag.where((row) =>
      row.id.in(advance ?? []),
    ).all();

    expect(flags.map((flag) => flag.lessonId)).toStrictEqual([changed?.id]);

    const lessons = await prisma.orm.public.Lesson.where((row) =>
      row.id.in([changed?.id ?? "", kept?.id ?? ""]),
    )
      .select("id", "specStatus")
      .all();

    expect(
      Object.fromEntries(lessons.map((lesson) => [lesson.id, lesson.specStatus])),
    ).toStrictEqual({ [changed?.id ?? ""]: "pending", [kept?.id ?? ""]: "completed" });

    await expect(
      prisma.orm.public.Course.where({ id: course.id }).firstOrThrow(),
    ).resolves.toMatchObject({ productReleaseId: second.id });
  });

  it("drops the old release's plans for lessons not written yet, also one being written", async () => {
    const { course, first, page, second } = await mainCourse();
    const chapter = await libraryChapterFixture({ homeCourseId: course.id });
    const writerRunId = randomUUID();

    const [failed, writing] = await Promise.all([
      libraryLessonFixture({
        contentStatus: "failed",
        homeChapterId: chapter.id,
        specStatus: "completed",
      }),
      libraryLessonFixture({
        contentRunId: writerRunId,
        contentStatus: "running",
        homeChapterId: chapter.id,
        specStatus: "completed",
      }),
    ]);

    await advanceCourseRelease({
      comparison: comparison(page),
      courseId: course.id,
      fromReleaseId: first.id,
      toReleaseId: second.id,
    });

    await expect(
      completeLessonContent({ lessonId: writing.id, workflowRunId: writerRunId }),
    ).resolves.toBe(false);

    const replans = await Promise.all(
      [failed, writing].map((lesson) =>
        claimLibraryGeneration({
          id: lesson.id,
          target: "lessonSpec",
          workflowRunId: randomUUID(),
        }),
      ),
    );

    expect(replans).toStrictEqual(["claimed", "claimed"]);
  });

  it("flags a lesson written while the comparison ran, since nothing compared it", async () => {
    const { course, first, page, second } = await mainCourse();
    const chapter = await libraryChapterFixture({ homeCourseId: course.id });
    const writerRunId = randomUUID();
    const state = { courseId: course.id, fromReleaseId: first.id, toReleaseId: second.id };

    const writing = await libraryLessonFixture({
      contentRunId: writerRunId,
      contentStatus: "running",
      homeChapterId: chapter.id,
      specStatus: "completed",
    });

    const compared = await loadComparisonInput(state);

    await expect(
      completeLessonContent({ lessonId: writing.id, workflowRunId: writerRunId }),
    ).resolves.toBe(true);

    const advance = await advanceCourseRelease({
      ...state,
      comparison: comparison(page, { keptLessonIds: compared.lessons.map(({ id }) => id) }),
    });

    const flags = await prisma.orm.public.ContentReviewFlag.where((row) =>
      row.id.in(advance ?? []),
    ).all();

    expect(flags.map((flag) => flag.lessonId)).toStrictEqual([writing.id]);

    await expect(
      prisma.orm.public.Lesson.where({ id: writing.id }).firstOrThrow(),
    ).resolves.toMatchObject({ specStatus: "pending" });
  });

  it("makes a writer that claims a lesson while the move waits plan it again", async () => {
    const { course, first, page, second } = await mainCourse();
    const chapter = await libraryChapterFixture({ homeCourseId: course.id });
    const writerRunId = randomUUID();

    const lessons = await Promise.all(
      [0, 1].map(() =>
        libraryLessonFixture({ homeChapterId: chapter.id, specStatus: "completed" }),
      ),
    );

    // The move locks the course's lessons in id order, so it holds the first while it waits on the second.
    const [target, busy] = lessons.toSorted((a, b) => a.id.localeCompare(b.id));

    if (!target || !busy) {
      throw new Error("Expected two lessons");
    }

    await found(
      prisma.orm.public.Lesson.where({ id: busy.id }).updateAll({ contentStatus: "running" }),
    );

    const holder = holdLessonLock(busy.id);
    const holderPid = await holder.pid;

    const advancing = advanceCourseRelease({
      comparison: comparison(page),
      courseId: course.id,
      fromReleaseId: first.id,
      toReleaseId: second.id,
    });

    const claimLesson = async () => {
      await claimLibraryGeneration({
        id: target.id,
        target: "lessonContent",
        workflowRunId: writerRunId,
      });

      return claimLibraryGeneration({
        id: target.id,
        target: "lessonSpec",
        workflowRunId: writerRunId,
      });
    };

    let writer: ReturnType<typeof claimLesson> | undefined;

    try {
      await waitForBlockedStatement(holderPid, /library_lessons/u);
      writer = claimLesson();
      const blockedWriter = waitForBlockedStatement(holderPid, /content_run_id/u);
      blockedWriter.catch(() => null);
      await Promise.race([writer, blockedWriter]);
    } finally {
      holder.release();
      await holder.done;
    }

    await advancing;

    await expect(writer).resolves.toBe("claimed");
  });

  it("finishes beside a writer and a source notice that flags one of the course's lessons", async () => {
    const { course, first, second } = await mainCourse();
    const chapter = await libraryChapterFixture({ homeCourseId: course.id });
    const writerRunId = randomUUID();

    const lessons = await Promise.all(
      [0, 1].map(() => libraryLessonFixture({ homeChapterId: chapter.id })),
    );

    // The move locks lessons in id order: it holds `flagged` while it waits on `writing`.
    const [flagged, writing] = lessons.toSorted((a, b) => a.id.localeCompare(b.id));

    if (!flagged || !writing) {
      throw new Error("Expected two lessons");
    }

    await found(
      prisma.orm.public.Lesson.where({ id: writing.id }).updateAll({
        contentRunId: writerRunId,
        contentStatus: "running",
      }),
    );

    const source = await sourceFixture();
    await libraryStepFixture({ lessonId: flagged.id, sourceId: source.id });
    const owed = await unnoticedSourceChangeFixture({ sourceId: source.id });

    const provenance = {
      generatedAt: NOW,
      model: "google/gemini-3.8-flash",
      promptVersion: "v1",
      runId: randomUUID(),
    };

    // The notice holds the source until its flags are written.
    const noticeHeld = Promise.withResolvers<number>();
    const flagLessons = Promise.withResolvers<null>();
    const createNotice = notices.createSourceChangeNotice;

    vi.spyOn(notices, "createSourceChangeNotice").mockImplementationOnce(async (input) => {
      const [backend] = await queryRows(
        sql`SELECT pg_backend_pid() AS pid`,
        { pid: "pg/int4@1" },
        input.tx,
      );

      noticeHeld.resolve(backend?.pid ?? 0);
      await flagLessons.promise;
      return createNotice(input);
    });

    const notice = recordSourceChangeNotice({
      ...owed,
      contentHash: source.contentHash,
      fields: ["text"],
      language: "en",
      message: "The source changed.",
      provenance,
      sourceId: source.id,
    });

    notice.catch((error: unknown) => noticeHeld.reject(error));
    const noticePid = await noticeHeld.promise;

    const writes: Promise<unknown>[] = [notice];

    try {
      const written = saveLessonContent({
        language: "en",
        lessonId: writing.id,
        screens: [
          {
            content: { text: "Version 2 renames the export menu." },
            kind: "explanation",
            mathItem: null,
            provenance: {
              ...provenance,
              sources: [{ contentHash: source.contentHash, sourceId: source.id }],
            },
            skillId: null,
          },
        ],
        summary: { ideas: [], shape: "hub" },
        workflowRunId: writerRunId,
      });

      written.catch(() => null);
      writes.push(written);
      await waitForBlockedStatement(noticePid, /FROM sources[\s\S]*FOR SHARE/u);

      const advancing = advanceCourseRelease({
        comparison: null,
        courseId: course.id,
        fromReleaseId: first.id,
        toReleaseId: second.id,
      });

      advancing.catch(() => null);
      writes.push(advancing);

      await waitForBlockedStatement(
        noticePid,
        /FROM library_lessons[\s\S]*FOR (?:NO KEY )?UPDATE/u,
      );
    } finally {
      flagLessons.resolve(null);
    }

    const outcomes = await Promise.allSettled(writes);

    expect(outcomes.filter((outcome) => outcome.status === "rejected")).toStrictEqual([]);
  });

  it("returns the committed move again on a retry, and nothing for a course that moved", async () => {
    const { course, first, page, second } = await mainCourse();
    const [changed] = await homedLessons(course.id, 1);
    assert(changed);
    const state = { courseId: course.id, fromReleaseId: first.id, toReleaseId: second.id };

    const compared = comparison(page);

    const advanced = await advanceCourseRelease({ ...state, comparison: compared });
    const retried = await advanceCourseRelease({ ...state, comparison: compared });

    expect(retried).toStrictEqual(advanced);
    expect(advanced).toHaveLength(1);

    await expect(
      advanceCourseRelease({ ...state, comparison: comparison(page) }),
    ).resolves.toBeNull();

    await expect(
      countRows(prisma.orm.public.ContentReviewFlag.where({ lessonId: changed.id })),
    ).resolves.toBe(1);
  });
});

describe(saveWhatsNewSkills, () => {
  it("saves each new skill once per release and language, however often the update runs", async () => {
    const { course, second } = await mainCourse();

    const input = {
      courseId: course.id,
      provenance: comparison({ contentHash: "h", id: "s" }).provenance,
      releaseId: second.id,
      whatsNew: {
        level: "beginner" as const,
        offer: "Learn the new export panel.",
        skills: [{ description: "Export from the new panel.", name: "Export a file" }],
        title: "What's new in Test Product 2",
      },
    };

    const [saved, again] = await Promise.all([
      saveWhatsNewSkills(input),
      saveWhatsNewSkills(input),
    ]);

    expect(again).toStrictEqual(saved);
    expect(saved.map((skill) => skill.name)).toStrictEqual(["Export a file"]);
  });
});

describe(loadReleaseComparison, () => {
  it("reads an older release's notes from a changelog whose newer releases fill its top", async () => {
    const { course, first, page, product, second } = await mainCourse();
    const newer = `Test Product 20 adds sync.\n${"Fixes and improvements.\n".repeat(4000)}`;

    await Promise.all([
      found(
        prisma.orm.public.Source.where({ id: page.id }).updateAll({
          extractedText: `${newer}${second.name} moves export to a panel.`,
        }),
      ),
      productReleaseFixture({ name: "Test Product 20", productId: product.id }),
    ]);

    const input = await loadComparisonInput({
      courseId: course.id,
      fromReleaseId: first.id,
      toReleaseId: second.id,
    });

    expect(input.page.text).toContain(`${second.name} moves export to a panel.`);
  });

  it("skips a release whose comparison failed for good on the same notes, and only that one", async () => {
    const { course, first, page, product, second } = await mainCourse();
    const third = await productReleaseFixture({ name: "Test Product 3", productId: product.id });
    const toSecond = { courseId: course.id, fromReleaseId: first.id, toReleaseId: second.id };

    await recordUncomparableRelease({
      contentHash: page.contentHash,
      courseId: course.id,
      releaseId: second.id,
    });

    await expect(loadReleaseComparison(toSecond)).resolves.toStrictEqual({
      status: "uncomparable",
    });

    await expect(
      loadReleaseComparison({ ...toSecond, toReleaseId: third.id }),
    ).resolves.toMatchObject({ status: "ready" });

    await found(
      prisma.orm.public.Source.where({ id: page.id }).updateAll({ contentHash: randomUUID() }),
    );

    await expect(loadReleaseComparison(toSecond)).resolves.toMatchObject({ status: "ready" });
  });
});
