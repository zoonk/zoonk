import { randomUUID } from "node:crypto";
import { checkMindMapImage } from "@zoonk/ai/tasks/mind-maps/mind-map-check";
import { generateMindMapImage } from "@zoonk/ai/tasks/mind-maps/mind-map-image";
import { generateMindMapStructure } from "@zoonk/ai/tasks/mind-maps/mind-map-structure";
import { uploadImage } from "@zoonk/core/images/upload-image";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { libraryChapterFixture } from "@zoonk/testing/fixtures/library-chapters";
import {
  chapterLessonFixture,
  libraryLessonFixture,
} from "@zoonk/testing/fixtures/library-lessons";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FatalError, sleep } from "workflow";
import { getRun } from "workflow/api";
import { getStartMock } from "../_test-utils/start-mock";
import { TEST_IMAGE, imageProvenance } from "../images/_test-utils/image-results";
import { lessonContentWorkflow } from "../lessons/lesson-content-workflow";
import { chapterMindMapWorkflow } from "./chapter-mind-map-workflow";
import { startOwedMindMapRedraws } from "./start-owed-mind-map-redraws";

const structure = {
  branches: ["Cells", "Nucleus", "Membrane"].map((title) => ({
    drawing: "a cell",
    explanation: `${title} in one sentence.`,
    points: [`A point on ${title}`],
    title,
  })),
  centralIdea: "Cells are the units of life.",
  comparison: null,
  summary: "Every living thing is made of cells.",
  title: "Cells",
};

const passedMapCheck = {
  data: { missing: [], passed: true, problems: [], transcript: [], unknown: [] },
  provenance: imageProvenance,
};

const failedMapCheck = {
  data: {
    missing: [],
    passed: false,
    problems: ["words that aren't in the map's text: 'Celss', 'Nucelus', 'Membrnae'"],
    transcript: ["Celss", "Nucelus", "Membrnae"],
    unknown: ["celss", "nucelus", "membrnae"],
  },
  provenance: imageProvenance,
};

const slipMapCheck = {
  data: {
    missing: ["nucleus"],
    passed: true,
    problems: ["words that aren't in the map's text: 'Nucelus'"],
    transcript: ["Cells", "Nucelus", "Membrane"],
    unknown: ["nucelus"],
  },
  provenance: imageProvenance,
};

const drawnPicture = {
  data: { image: TEST_IMAGE, mediaType: "image/webp" },
  prompt: "",
  provenance: imageProvenance,
};

type MapCheck = Awaited<ReturnType<typeof checkMindMapImage>>;

/** Answers each check in turn and records the picture the map showed while it ran. */
function answerChecks(chapterId: string, answers: (Error | MapCheck)[]): (string | null)[] {
  const shown: (string | null)[] = [];

  vi.mocked(checkMindMapImage).mockImplementation(async () => {
    const row = foundRow(await db.query.chapterMindMaps.findFirst({ where: { chapterId } }));
    const answer = answers[shown.length];

    shown.push(row.imageUrl);

    if (!answer || answer instanceof Error) {
      throw answer ?? new Error("Unexpected check");
    }

    return answer;
  });

  return shown;
}

function serveStoredPictures() {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(TEST_IMAGE, { headers: { "content-type": "image/webp" } })),
  );
}

async function claimedChapter() {
  const [chapter, lesson] = await Promise.all([
    libraryChapterFixture({ title: "Cells" }),
    libraryLessonFixture({ contentStatus: "completed", title: "What a cell is" }),
  ]);

  await chapterLessonFixture({ chapterId: chapter.id, lessonId: lesson.id, position: 0 });

  await db
    .insert(tables.chapterMindMaps)
    .values({ chapterId: chapter.id, language: "en", status: "running" });

  return chapter;
}

describe(chapterMindMapWorkflow, () => {
  beforeEach(() => {
    vi.mocked(generateMindMapStructure).mockResolvedValue({
      data: structure,
      provenance: imageProvenance,
      systemPrompt: "",
      usage: {} as never,
      userPrompt: "",
    });

    vi.mocked(generateMindMapImage).mockResolvedValue(drawnPicture);
    vi.mocked(checkMindMapImage).mockResolvedValue(passedMapCheck);

    serveStoredPictures();

    vi.mocked(uploadImage).mockImplementation(({ fileName }) =>
      Promise.resolve({ data: `https://blob.test/${fileName}-${randomUUID()}`, error: null }),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("sweeps owed shared redraws through the learner map's same run token", async () => {
    const chapter = await claimedChapter();

    await db
      .update(tables.chapterMindMaps)
      .set({ redrawOwedAt: new Date(), status: "completed", structure })
      .where(eq(tables.chapterMindMaps.chapterId, chapter.id));

    await startOwedMindMapRedraws();

    expect(getStartMock()).toHaveBeenCalledWith(
      chapterMindMapWorkflow,
      [{ chapterId: chapter.id, redraw: true }],
      { hook: { token: `mind-map:${chapter.id}` } },
    );
  });

  it.each([false, true])(
    "settles an owed redraw with its outline ready (failure: %s)",
    async (fails) => {
      const chapter = await claimedChapter();

      await db
        .update(tables.chapterMindMaps)
        .set({ redrawOwedAt: new Date(), status: "completed", structure })
        .where(eq(tables.chapterMindMaps.chapterId, chapter.id));

      if (fails) {
        vi.mocked(generateMindMapImage).mockRejectedValueOnce(new Error("draw failed"));
      }

      const run = chapterMindMapWorkflow({ chapterId: chapter.id, redraw: true });

      const outcome = await run.then(
        (result) => ({ result }),
        (error: unknown) => ({ error: error instanceof Error ? error.message : String(error) }),
      );

      expect(outcome).toStrictEqual(
        fails ? { error: "draw failed" } : { result: { hasImage: true } },
      );

      await expect(
        db.query.chapterMindMaps.findFirst({ where: { chapterId: chapter.id } }).then(foundRow),
      ).resolves.toMatchObject({
        redrawAttempts: 1,
        redrawOwedAt: null,
        status: "completed",
        structure,
      });
    },
  );

  it("takes over an owed redraw only once the run that owns it ended, however long it went quiet", async () => {
    const chapter = await claimedChapter();
    const ownerStatuses = ["running", "failed"];

    await db
      .update(tables.chapterMindMaps)
      .set({
        redrawOwedAt: new Date(),
        runId: "owner-run",
        status: "running",
        structure,
        updatedAt: new Date(Date.now() - 24 * 60 * 60 * 1000),
      })
      .where(eq(tables.chapterMindMaps.chapterId, chapter.id));

    vi.mocked(getRun).mockImplementation(
      () =>
        ({
          exists: Promise.resolve(true),
          status: Promise.resolve(ownerStatuses.shift() ?? "completed"),
        }) as never,
    );

    const whileLive = await chapterMindMapWorkflow({ chapterId: chapter.id, redraw: true });
    const drawsWhileLive = vi.mocked(generateMindMapImage).mock.calls.length;
    const afterEnd = await chapterMindMapWorkflow({ chapterId: chapter.id, redraw: true });

    expect({
      afterEnd,
      drawsWhileLive,
      row: foundRow(await db.query.chapterMindMaps.findFirst({ where: { chapterId: chapter.id } })),
      whileLive,
    }).toMatchObject({
      afterEnd: { hasImage: true },
      drawsWhileLive: 0,
      row: { imageUrl: expect.any(String), redrawOwedAt: null, status: "completed" },
      whileLive: { hasImage: false },
    });
  });

  it("writes the chapter's lessons through their own runs first, keeping the map on its way", async () => {
    const chapter = await claimedChapter();
    const unwritten = await libraryLessonFixture({ title: "Inside a cell" });

    await chapterLessonFixture({ chapterId: chapter.id, lessonId: unwritten.id, position: 1 });

    await db
      .update(tables.chapterMindMaps)
      .set({ updatedAt: new Date(Date.now() - 9 * 60 * 1000) })
      .where(eq(tables.chapterMindMaps.chapterId, chapter.id));

    getStartMock().mockResolvedValue({ runId: "lesson-run" } as never);

    const writing = [true, false];

    vi.mocked(getRun).mockImplementation(
      () =>
        ({
          exists: Promise.resolve(true),
          status: Promise.resolve(writing.shift() ? "running" : "completed"),
        }) as never,
    );

    vi.mocked(sleep).mockImplementation(async () => {
      const held = foundRow(
        await db.query.chapterMindMaps.findFirst({ where: { chapterId: chapter.id } }),
      );

      expect(held).toMatchObject({ runId: "test-run-id", status: "running" });
      expect(Date.now() - held.updatedAt.getTime()).toBeLessThan(60 * 1000);

      await db
        .update(tables.lessons)
        .set({ contentStatus: "completed" })
        .where(eq(tables.lessons.id, unwritten.id));
    });

    await expect(
      chapterMindMapWorkflow({
        chapterId: chapter.id,
        lessons: { forExam: true, ids: [unwritten.id] },
      }),
    ).resolves.toStrictEqual({ hasImage: true });

    expect(getStartMock()).toHaveBeenCalledExactlyOnceWith(
      lessonContentWorkflow,
      [{ analytics: undefined, forExam: true, lessonId: unwritten.id, wait: "learner" }],
      { hook: { token: `lesson-content:${unwritten.id}` } },
    );

    expect(sleep).toHaveBeenCalledOnce();

    expect(generateMindMapStructure).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        chapter: expect.objectContaining({
          lessons: [
            expect.objectContaining({ title: "What a cell is" }),
            expect.objectContaining({ title: "Inside a cell" }),
          ],
        }),
      }),
    );
  });

  it("fails the map instead of drawing part of the chapter when a lesson's run ends unwritten", async () => {
    const chapter = await claimedChapter();

    const missing = await libraryLessonFixture({
      contentStatus: "failed",
      title: "The missing half",
    });

    await chapterLessonFixture({ chapterId: chapter.id, lessonId: missing.id, position: 1 });
    getStartMock().mockResolvedValue({ runId: "failed-lesson-run" } as never);

    vi.mocked(getRun).mockImplementation(
      () => ({ exists: Promise.resolve(true), status: Promise.resolve("failed") }) as never,
    );

    await expect(
      chapterMindMapWorkflow({
        chapterId: chapter.id,
        lessons: { forExam: false, ids: [missing.id] },
      }),
    ).rejects.toThrow();

    expect(generateMindMapStructure).not.toHaveBeenCalled();

    await expect(
      db.query.chapterMindMaps.findFirst({ where: { chapterId: chapter.id } }).then(foundRow),
    ).resolves.toMatchObject({ status: "failed" });
  });

  it("waits for a lesson its owner still writes after the lesson run it started ended", async () => {
    const chapter = await claimedChapter();

    const owned = await libraryLessonFixture({
      contentRunId: "owner-run",
      contentStatus: "running",
      title: "Inside a cell",
    });

    await chapterLessonFixture({ chapterId: chapter.id, lessonId: owned.id, position: 1 });
    getStartMock().mockResolvedValue({ runId: "joined-lesson-run" } as never);

    const ownerWriting = [true, false];

    vi.mocked(getRun).mockImplementation(
      (runId) =>
        ({
          exists: Promise.resolve(true),
          status: Promise.resolve(
            runId === "owner-run" && ownerWriting.shift() ? "running" : "completed",
          ),
        }) as never,
    );

    vi.mocked(sleep).mockImplementation(async () => {
      await db
        .update(tables.lessons)
        .set({ contentStatus: "completed" })
        .where(eq(tables.lessons.id, owned.id));
    });

    await expect(
      chapterMindMapWorkflow({
        chapterId: chapter.id,
        lessons: { forExam: false, ids: [owned.id] },
      }),
    ).resolves.toStrictEqual({ hasImage: true });

    expect(sleep).toHaveBeenCalledOnce();

    expect(generateMindMapStructure).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        chapter: expect.objectContaining({
          lessons: [
            expect.objectContaining({ title: "What a cell is" }),
            expect.objectContaining({ title: "Inside a cell" }),
          ],
        }),
      }),
    );
  });

  it("shows the map as soon as its picture is drawn, then checks its words", async () => {
    const chapter = await claimedChapter();

    vi.mocked(checkMindMapImage).mockImplementation(async ({ image }) => {
      await expect(
        db.query.chapterMindMaps.findFirst({ where: { chapterId: chapter.id } }).then(foundRow),
      ).resolves.toMatchObject({ imageUrl: expect.any(String), status: "completed" });

      expect(image.data.byteLength).toBeGreaterThan(0);

      return passedMapCheck;
    });

    await expect(chapterMindMapWorkflow({ chapterId: chapter.id })).resolves.toStrictEqual({
      hasImage: true,
    });

    expect(checkMindMapImage).toHaveBeenCalledOnce();
    expect(generateMindMapImage).toHaveBeenCalledOnce();

    await expect(
      db.query.chapterMindMaps.findFirst({ where: { chapterId: chapter.id } }).then(foundRow),
    ).resolves.toMatchObject({
      imageModel: imageProvenance.model,
      runId: "test-run-id",
      status: "completed",
      structure,
    });
  });

  it("draws the picture again when its check finds mistakes, and shows the redraw only once it passed", async () => {
    const chapter = await claimedChapter();
    const shown = answerChecks(chapter.id, [failedMapCheck, passedMapCheck]);

    await expect(chapterMindMapWorkflow({ chapterId: chapter.id })).resolves.toStrictEqual({
      hasImage: true,
    });

    expect(vi.mocked(generateMindMapImage).mock.calls[1]?.[0]).toMatchObject({
      corrections: failedMapCheck.data.problems,
    });

    const [first, duringSecondCheck] = shown;

    const map = foundRow(
      await db.query.chapterMindMaps.findFirst({ where: { chapterId: chapter.id } }),
    );

    expect(duringSecondCheck).toBe(first);
    expect(map.imageUrl).not.toBe(first);
    expect(map).toMatchObject({ imageCheckedAt: expect.any(Date), status: "completed" });
  });

  it("replaces a picture that has one wrong word with a redraw that has none", async () => {
    const chapter = await claimedChapter();
    const shown = answerChecks(chapter.id, [slipMapCheck, passedMapCheck]);

    await chapterMindMapWorkflow({ chapterId: chapter.id });

    expect(vi.mocked(generateMindMapImage).mock.calls[1]?.[0]).toMatchObject({
      corrections: slipMapCheck.data.problems,
    });

    const map = foundRow(
      await db.query.chapterMindMaps.findFirst({ where: { chapterId: chapter.id } }),
    );

    expect(map.imageUrl).not.toBe(shown[0]);
    expect(map).toMatchObject({ imageCheckedAt: expect.any(Date), status: "completed" });
  });

  it.each([
    { name: "has as many wrong words", second: slipMapCheck },
    { name: "fails its check", second: failedMapCheck },
    { name: "can't be checked", second: new Error("check failed") },
  ])("keeps a picture that passed when its redraw $name", async ({ second }) => {
    const chapter = await claimedChapter();
    const shown = answerChecks(chapter.id, [slipMapCheck, second]);

    await expect(chapterMindMapWorkflow({ chapterId: chapter.id })).resolves.toStrictEqual({
      hasImage: true,
    });

    expect(generateMindMapImage).toHaveBeenCalledTimes(2);

    await expect(
      db.query.chapterMindMaps.findFirst({ where: { chapterId: chapter.id } }).then(foundRow),
    ).resolves.toMatchObject({
      imageCheckedAt: expect.any(Date),
      imageUrl: shown[0],
      status: "completed",
    });
  });

  it("keeps a picture that passed when its redraw can't be drawn", async () => {
    const chapter = await claimedChapter();
    const shown = answerChecks(chapter.id, [slipMapCheck]);

    vi.mocked(generateMindMapImage)
      .mockResolvedValueOnce(drawnPicture)
      .mockRejectedValueOnce(new Error("draw failed"));

    await expect(chapterMindMapWorkflow({ chapterId: chapter.id })).resolves.toStrictEqual({
      hasImage: true,
    });

    await expect(
      db.query.chapterMindMaps.findFirst({ where: { chapterId: chapter.id } }).then(foundRow),
    ).resolves.toMatchObject({
      imageCheckedAt: expect.any(Date),
      imageUrl: shown[0],
      status: "completed",
    });
  });

  it("keeps only the outline when the second picture fails its check too", async () => {
    const chapter = await claimedChapter();
    vi.mocked(checkMindMapImage).mockResolvedValue(failedMapCheck);

    await expect(chapterMindMapWorkflow({ chapterId: chapter.id })).resolves.toStrictEqual({
      hasImage: false,
    });

    expect(generateMindMapImage).toHaveBeenCalledTimes(2);

    await expect(
      db.query.chapterMindMaps.findFirst({ where: { chapterId: chapter.id } }).then(foundRow),
    ).resolves.toMatchObject({
      imageUrl: null,
      status: "completed",
      structure,
      thumbnailUrl: null,
    });
  });

  it("marks the map failed when its run fails before it's shown, so the learner can ask again", async () => {
    const chapter = await claimedChapter();
    vi.mocked(generateMindMapImage).mockRejectedValue(new Error("The image model is down."));

    await expect(chapterMindMapWorkflow({ chapterId: chapter.id })).rejects.toThrow(
      "The image model is down.",
    );

    await expect(
      db.query.chapterMindMaps.findFirst({ where: { chapterId: chapter.id } }).then(foundRow),
    ).resolves.toMatchObject({ status: "failed", structure });
  });

  it("never retries a drawn picture its storage refused, which would pay to draw it again", async () => {
    const chapter = await claimedChapter();

    vi.mocked(uploadImage).mockResolvedValue({
      data: null,
      error: new Error("The private Blob store isn't configured"),
    });

    const run = chapterMindMapWorkflow({ chapterId: chapter.id });

    await expect(run).rejects.toBeInstanceOf(FatalError);
    expect(generateMindMapImage).toHaveBeenCalledOnce();

    await expect(
      db.query.chapterMindMaps.findFirst({ where: { chapterId: chapter.id } }).then(foundRow),
    ).resolves.toMatchObject({ imageUrl: null, status: "failed" });
  });

  it("keeps the shown map when its check can't run", async () => {
    const chapter = await claimedChapter();
    vi.mocked(checkMindMapImage).mockRejectedValue(new Error("The reader is down."));

    await expect(chapterMindMapWorkflow({ chapterId: chapter.id })).rejects.toThrow(
      "The reader is down.",
    );

    await expect(
      db.query.chapterMindMaps.findFirst({ where: { chapterId: chapter.id } }).then(foundRow),
    ).resolves.toMatchObject({ imageUrl: expect.any(String), status: "completed" });
  });
});
