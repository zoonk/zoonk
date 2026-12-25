import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { libraryChapterFixture } from "@zoonk/testing/fixtures/library-chapters";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { countDatabaseStatements } from "@zoonk/testing/statement-counter";
import { describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { signedInCourseGoal } from "../view-models/_test-utils/course-goal";
import { getChapterMindMap } from "./get-chapter-mind-map";
import { getChapterMindMapStatus } from "./get-chapter-mind-map-status";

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

describe(getChapterMindMapStatus, () => {
  it("reads a map on its way, run or owed, without writing", async () => {
    const { goal, chapters, user } = await signedInCourseGoal({
      statuses: ["done", "done", "todo", "todo"],
    });

    const chapterId = chapters[0]!.id;
    const reader = vi.fn<() => Promise<string | null>>().mockResolvedValue("writing");
    vi.stubGlobal("zoonkMapRunReader", reader);

    await db
      .insert(tables.chapterMindMaps)
      .values({ chapterId, language: "en", runId: "writing", status: "running" });

    await db
      .insert(tables.usageRecords)
      .values({ kind: "mindMap", targetId: chapterId, userId: user.id });

    const counts = await countDatabaseStatements(() =>
      getChapterMindMapStatus({ chapterId, goalId: goal.id }),
    );

    expect(counts.writes).toBe(0);
    expect(counts.result).toStrictEqual({ mindMap: { status: "writingLessons" }, status: "ready" });

    await db
      .update(tables.lessons)
      .set({ contentStatus: "completed" })
      .where(matching.lessons({ chapters: { chapterId } }));

    await expect(getChapterMindMapStatus({ chapterId, goalId: goal.id })).resolves.toStrictEqual({
      mindMap: { status: "drawing" },
      status: "ready",
    });

    await db
      .update(tables.chapterMindMaps)
      .set({ updatedAt: new Date("2020-01-01T00:00:00Z") })
      .where(eq(tables.chapterMindMaps.chapterId, chapterId));

    reader.mockResolvedValue(null);

    await db
      .insert(tables.followUps)
      .values({
        input: { chapterId, goalId: goal.id },
        key: chapterId,
        kind: "makeChapterMindMap",
        userId: user.id,
      });

    await expect(getChapterMindMapStatus({ chapterId, goalId: goal.id })).resolves.toStrictEqual({
      mindMap: { status: "drawing" },
      status: "ready",
    });

    await db.delete(tables.followUps).where(eq(tables.followUps.userId, user.id));

    await expect(getChapterMindMapStatus({ chapterId, goalId: goal.id })).resolves.toStrictEqual({
      mindMap: { status: "failed" },
      status: "ready",
    });
  });

  it.each([
    { name: "running", stale: false, status: "running" },
    { name: "stale", stale: true, status: "running" },
    { name: "failed", stale: false, status: "failed" },
    { name: "invalidCompleted", stale: false, status: "completed" },
    { name: "ready", stale: false, status: "completed" },
  ] as const)("keeps the full view's $name status, without changing any rows", async (state) => {
    const { goal, chapters } = await signedInCourseGoal({
      statuses: ["done", "done", "todo", "todo"],
    });

    const chapterId = chapters[0]!.id;

    await db
      .update(tables.lessons)
      .set({ contentStatus: "completed" })
      .where(matching.lessons({ chapters: { chapterId } }));

    vi.stubGlobal("zoonkMapRunReader", async () => (state.stale ? null : "live"));

    const row = foundRow(
      await db
        .insert(tables.chapterMindMaps)
        .values({
          chapterId,
          language: "en",
          status: state.status,
          structure: state.name === "ready" ? STRUCTURE : undefined,
          updatedAt: state.stale ? new Date("2020-01-01T00:00:00Z") : new Date(),
        })
        .returning(),
    );

    const full = await getChapterMindMap({ chapterId, goalId: goal.id });

    expect(full.status).toBe("ready");

    const result = await getChapterMindMapStatus({ chapterId, goalId: goal.id });

    expect(result).toStrictEqual({
      mindMap: { status: full.status === "ready" ? full.mindMap.status : "" },
      status: "ready",
    });

    await expect(
      db.query.chapterMindMaps.findFirst({ where: { chapterId } }),
    ).resolves.toStrictEqual(row);
  });

  it("keeps language units unavailable and private chapters owner-only", async () => {
    const { goal, chapters } = await signedInCourseGoal({
      statuses: ["done", "done", "todo", "todo"],
    });

    const chapterId = chapters[0]!.id;
    await db.update(tables.goals).set({ kind: "language" }).where(eq(tables.goals.id, goal.id));

    await expect(getChapterMindMapStatus({ chapterId, goalId: goal.id })).resolves.toStrictEqual({
      mindMap: { status: "unavailable" },
      status: "ready",
    });

    const other = await userFixture();

    await db
      .update(tables.chapters)
      .set({ ownerId: other.id, visibility: "private" })
      .where(eq(tables.chapters.id, chapterId));

    await expect(getChapterMindMapStatus({ chapterId, goalId: goal.id })).resolves.toStrictEqual({
      status: "notFound",
    });
  });

  it("reads an unfinished chapter's map and keeps its access rules", async () => {
    const { goal, chapters } = await signedInCourseGoal();
    const chapterId = chapters[0]!.id;

    await expect(getChapterMindMapStatus({ chapterId, goalId: goal.id })).resolves.toStrictEqual({
      mindMap: { status: "available" },
      status: "ready",
    });

    const unrelated = await libraryChapterFixture();

    await expect(
      getChapterMindMapStatus({ chapterId: unrelated.id, goalId: goal.id }),
    ).resolves.toStrictEqual({ status: "notFound" });

    const other = await userFixture();
    mockSession(other.id);

    await expect(getChapterMindMapStatus({ chapterId, goalId: goal.id })).resolves.toStrictEqual({
      status: "notFound",
    });

    mockSession(null);

    await expect(getChapterMindMapStatus({ chapterId, goalId: goal.id })).resolves.toStrictEqual({
      status: "unauthorized",
    });
  });
});
