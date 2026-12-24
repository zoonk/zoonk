import { randomUUID } from "node:crypto";
import { countRows, executeSql, found, prisma, queryRows, sql } from "@zoonk/db";
import { goalFixture, planFixture, planItemFixture } from "@zoonk/testing/fixtures/goals";
import { libraryChapterFixture } from "@zoonk/testing/fixtures/library-chapters";
import {
  chapterLessonFixture,
  libraryLessonFixture,
} from "@zoonk/testing/fixtures/library-lessons";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { failChapterMindMap, showChapterMindMap } from "./chapter-mind-map-generation";
import { getChapterMindMap } from "./get-chapter-mind-map";
import { requestChapterMindMapFor } from "./request-chapter-mind-map";

async function learnerOf({ chapterId, lessonId }: { chapterId: string; lessonId: string }) {
  const user = await userFixture();
  const goal = await goalFixture({ userId: user.id });
  const plan = await planFixture({ goalId: goal.id });

  await planItemFixture({ chapterId, lessonId, planId: plan.id, position: 0 });

  return { chapterId, goalId: goal.id, userId: user.id };
}

/** A real table lock holds both requests at their map claim, after each read the map as available. */
async function askTogether(asks: Parameters<typeof requestChapterMindMapFor>[0][]) {
  const ready = Promise.withResolvers<number>();
  const release = Promise.withResolvers<null>();

  const locking = prisma.transaction(
    async (tx) => {
      await executeSql(sql`LOCK TABLE chapter_mind_maps IN SHARE MODE`, tx);

      const [connection] = await queryRows(
        sql`SELECT pg_backend_pid() AS pid`,
        { pid: "pg/int4@1" },
        tx,
      );

      ready.resolve(connection!.pid);
      await release.promise;
    },
    { timeout: 12_000 },
  );

  void locking.catch(ready.reject);
  const pid = await ready.promise;
  const requests = Promise.all(asks.map((ask) => requestChapterMindMapFor(ask)));

  try {
    await expect
      .poll(
        () =>
          queryRows(
            sql`
          SELECT query FROM pg_stat_activity
          WHERE datname = current_database() AND ${pid} = ANY(pg_blocking_pids(pid))
            AND query ~* 'chapter_mind_maps'
        `,
            { query: "pg/text@1" },
          ),
        { interval: 10, timeout: 4000 },
      )
      .toHaveLength(asks.length);
  } finally {
    release.resolve(null);
    await locking;
  }

  return requests;
}

/**
 * Holds `waiting`'s learner lock, so its request reads the map as available and then waits at its
 * claim while `meanwhile` runs.
 */
async function askHeldBack({
  meanwhile,
  waiting,
}: {
  meanwhile: () => Promise<void>;
  waiting: Parameters<typeof requestChapterMindMapFor>[0];
}) {
  const ready = Promise.withResolvers<number>();
  const release = Promise.withResolvers<null>();

  const locking = prisma.transaction(
    async (tx) => {
      await queryRows(
        sql`SELECT id FROM users WHERE id = ${waiting.userId}::uuid FOR UPDATE`,
        {},
        tx,
      );

      const [connection] = await queryRows(
        sql`SELECT pg_backend_pid() AS pid`,
        { pid: "pg/int4@1" },
        tx,
      );

      ready.resolve(connection!.pid);
      await release.promise;
    },
    { timeout: 12_000 },
  );

  void locking.catch(ready.reject);
  const pid = await ready.promise;
  const request = requestChapterMindMapFor(waiting);

  try {
    await expect
      .poll(
        () =>
          queryRows(
            sql`
          SELECT pid FROM pg_stat_activity
          WHERE datname = current_database() AND ${pid} = ANY(pg_blocking_pids(pid))
        `,
            { pid: "pg/int4@1" },
          ),
        { interval: 10, timeout: 4000 },
      )
      .toHaveLength(1);

    await meanwhile();
  } finally {
    release.resolve(null);
    await locking;
  }

  return request;
}

async function writtenChapter() {
  const [chapter, lesson] = await Promise.all([
    libraryChapterFixture(),
    libraryLessonFixture({ contentStatus: "completed" }),
  ]);

  await chapterLessonFixture({ chapterId: chapter.id, lessonId: lesson.id, position: 0 });

  return { chapterId: chapter.id, lessonId: lesson.id };
}

const STRUCTURE = {
  branches: ["Atom", "Nucleus", "Electron"].map((title) => ({
    drawing: title,
    explanation: `What ${title} means`,
    points: [title],
    title,
  })),
  centralIdea: "Matter is made of atoms",
  comparison: null,
  summary: "Atoms have a nucleus and electrons",
  title: "Atoms",
};

describe("a request that read the map as available, then waited at its claim", () => {
  it("joins the map another learner started meanwhile for free, even at its limit", async () => {
    const chapter = await writtenChapter();
    const [first, waiting] = await Promise.all([learnerOf(chapter), learnerOf(chapter)]);

    await prisma.orm.public.UsageRecord.createAndCount(
      [1, 2, 3].map(() => ({
        generated: true,
        kind: "mindMap" as const,
        targetId: randomUUID(),
        userId: waiting.userId,
      })),
    );

    const result = await askHeldBack({
      meanwhile: async () => {
        await expect(requestChapterMindMapFor(first)).resolves.toMatchObject({ status: "drawing" });
      },
      waiting,
    });

    expect(result.status).toBe("drawing");

    await expect(
      countRows(prisma.orm.public.UsageRecord.where({ userId: waiting.userId })),
    ).resolves.toBe(3);
  });

  it("finds the map another learner finished meanwhile ready, and neither charges nor redraws it", async () => {
    const chapter = await writtenChapter();
    const [first, waiting] = await Promise.all([learnerOf(chapter), learnerOf(chapter)]);

    const result = await askHeldBack({
      meanwhile: async () => {
        await expect(requestChapterMindMapFor(first)).resolves.toMatchObject({ status: "drawing" });

        await found(
          prisma.orm.public.ChapterMindMap.where({ chapterId: chapter.chapterId }).updateAll({
            status: "completed",
            structure: STRUCTURE,
          }),
        );
      },
      waiting,
    });

    expect(result.status).toBe("ready");

    await expect(
      prisma.orm.public.ChapterMindMap.where({ chapterId: chapter.chapterId })
        .select("status")
        .first(),
    ).resolves.toStrictEqual({ status: "completed" });

    await expect(
      countRows(prisma.orm.public.UsageRecord.where({ userId: waiting.userId })),
    ).resolves.toBe(0);
  });
});

describe("two learners asking for the same new map at once", () => {
  it("charges and owes the run only to the learner whose request starts it; the other joins for free", async () => {
    const [chapter, lesson] = await Promise.all([libraryChapterFixture(), libraryLessonFixture()]);

    await chapterLessonFixture({ chapterId: chapter.id, lessonId: lesson.id, position: 0 });

    const asks = await Promise.all([
      learnerOf({ chapterId: chapter.id, lessonId: lesson.id }),
      learnerOf({ chapterId: chapter.id, lessonId: lesson.id }),
    ]);

    const results = await askTogether(asks);

    expect(results.map((result) => result.status)).toStrictEqual([
      "writingLessons",
      "writingLessons",
    ]);

    const charged = await Promise.all(
      asks.map(async ({ userId }) => ({
        claims: await countRows(prisma.orm.public.UsageRecord.where({ userId })),
        owed: await countRows(prisma.orm.public.FollowUp.where({ userId })),
      })),
    );

    expect(charged.toSorted((a, b) => a.claims - b.claims)).toStrictEqual([
      { claims: 0, owed: 0 },
      { claims: 2, owed: 1 },
    ]);
  });
});

describe("a chapter map shared across learners", () => {
  it("joins a quiet drawing with its run id and no second charge", async () => {
    const chapter = await writtenChapter();
    vi.stubGlobal("zoonkMapRunReader", async () => "quiet");
    const first = await learnerOf(chapter);
    const other = await learnerOf(chapter);
    await requestChapterMindMapFor(first);
    await prisma.orm.public.FollowUp.where({ userId: first.userId }).deleteAndCount();

    await found(
      prisma.orm.public.ChapterMindMap.where({ chapterId: chapter.chapterId }).updateAll({
        runId: "quiet",
        structure: STRUCTURE,
        updatedAt: new Date(Date.now() - 11 * 60_000),
      }),
    );

    mockSession(first.userId);

    await expect(getChapterMindMap(first)).resolves.toMatchObject({
      mindMap: { status: "drawing" },
    });

    await expect(requestChapterMindMapFor(other)).resolves.toStrictEqual({
      generationId: "quiet",
      status: "drawing",
    });

    await expect(
      countRows(prisma.orm.public.UsageRecord.where({ userId: other.userId })),
    ).resolves.toBe(0);

    await expect(
      countRows(prisma.orm.public.FollowUp.where({ userId: other.userId })),
    ).resolves.toBe(0);

    await showChapterMindMap({ chapterId: first.chapterId, drawn: null, runId: "quiet" });

    await expect(getChapterMindMap(first)).resolves.toMatchObject({ mindMap: { status: "ready" } });
  });

  it("replaces a freshly stalled run once and ignores its late failure and picture", async () => {
    vi.stubGlobal("zoonkMapRunReader", async () => null);
    const chapter = await writtenChapter();
    const asks = await Promise.all([learnerOf(chapter), learnerOf(chapter)]);
    const where = { chapterId: chapter.chapterId };

    await prisma.orm.public.ChapterMindMap.create({
      ...where,
      language: "en",
      runId: "stalled",
      status: "running",
      structure: STRUCTURE,
    });

    await Promise.all(asks.map((ask) => requestChapterMindMapFor(ask)));
    await failChapterMindMap({ ...where, runId: "stalled" });
    await showChapterMindMap({ ...where, drawn: null, runId: "stalled" });

    await expect(prisma.orm.public.ChapterMindMap.where(where).first()).resolves.toMatchObject({
      runId: null,
      status: "running",
    });

    await expect(
      countRows(
        prisma.orm.public.UsageRecord.where({ kind: "mindMap", targetId: chapter.chapterId }),
      ),
    ).resolves.toBe(1);

    await expect(
      countRows(prisma.orm.public.FollowUp.where({ key: `${chapter.chapterId}:launch` })),
    ).resolves.toBe(1);
  });
});
