import { checkMindMapImage } from "@zoonk/ai/tasks/mind-maps/mind-map-check";
import { generateMindMapImage } from "@zoonk/ai/tasks/mind-maps/mind-map-image";
import { generateMindMapStructure } from "@zoonk/ai/tasks/mind-maps/mind-map-structure";
import { listFollowUps } from "@zoonk/core/follow-ups/follow-up-rows";
import { uploadImage } from "@zoonk/core/images/upload-image";
import { requestChapterMindMapFor } from "@zoonk/core/mind-maps/request-chapter-mind-map";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { goalFixture, planFixture, planItemFixture } from "@zoonk/testing/fixtures/goals";
import { libraryChapterFixture } from "@zoonk/testing/fixtures/library-chapters";
import {
  chapterLessonFixture,
  libraryLessonFixture,
} from "@zoonk/testing/fixtures/library-lessons";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { taskResult } from "@zoonk/testing/task-result";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FatalError, sleep } from "workflow";
import { getRun } from "workflow/api";
import {
  companyLearner,
  getBillPeriod,
  listCharges,
  payingCompany,
} from "../../../../../packages/core/src/_test-utils/company-learner";
import {
  coveredLearner,
  findOwnHolds,
} from "../../../../../packages/core/src/teams/_test-utils/covered-learner";
import {
  payingTeam,
  readMonth,
} from "../../../../../packages/core/src/teams/_test-utils/paying-team";
import { spendOn } from "../../../../../packages/core/src/teams/_test-utils/spend-on";
import { getStartMock } from "../_test-utils/start-mock";
import { imageProvenance } from "../images/_test-utils/image-results";
import { mockImageUploads, serveStoredPictures } from "../images/_test-utils/mock-picture-models";
import { lessonContentWorkflow } from "../lessons/lesson-content-workflow";
import { answerChecks, drawnPicture } from "./_test-utils/map-checks";
import { toChapterMindMapInput } from "./chapter-mind-map-input";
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

const passedMapCheck = taskResult({
  missing: [],
  passed: true,
  problems: [],
  transcript: [],
  unknown: [],
});

const failedMapCheck = taskResult({
  missing: [],
  passed: false,
  problems: ["words that aren't in the map's text: 'Celss', 'Nucelus', 'Membrnae'"],
  transcript: ["Celss", "Nucelus", "Membrnae"],
  unknown: ["celss", "nucelus", "membrnae"],
});

const slipMapCheck = taskResult({
  missing: ["nucleus"],
  passed: true,
  problems: ["words that aren't in the map's text: 'Nucelus'"],
  transcript: ["Cells", "Nucelus", "Membrane"],
  unknown: ["nucelus"],
});

function readMap(chapterId: string) {
  return db.query.chapterMindMaps.findFirst({ where: { chapterId } }).then(foundRow);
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

/** Asks for the map as the learner's tap does, then runs what that owes them. */
async function askAndDraw(ask: { chapterId: string; goalId: string; userId: string }) {
  await expect(requestChapterMindMapFor(ask)).resolves.toMatchObject({ status: "drawing" });

  const owed = await listFollowUps(ask.userId);

  const launch = owed
    .filter((row) => row.kind === "makeChapterMindMap")
    .find(({ input }) => input.chapterId === ask.chapterId)?.input.launch;

  if (!launch) {
    throw new Error("Expected the request to owe the map's run");
  }

  return chapterMindMapWorkflow(toChapterMindMapInput({ chapterId: ask.chapterId, launch }));
}

/** Each map call's hold since the last time, in the order outline, pictures, checks. */
function takeCallHolds() {
  const tasks = [generateMindMapStructure, generateMindMapImage, checkMindMapImage];

  return tasks.flatMap((task) => {
    const holds = vi.mocked(task).mock.calls.map(([{ analytics }]) => analytics?.holdId ?? null);
    vi.mocked(task).mockClear();
    return holds;
  });
}

function failNextDrawing() {
  vi.mocked(generateMindMapImage).mockRejectedValueOnce(new Error("down"));
}

describe(chapterMindMapWorkflow, () => {
  beforeEach(() => {
    vi.mocked(generateMindMapStructure).mockResolvedValue(taskResult(structure));

    vi.mocked(generateMindMapImage).mockResolvedValue(drawnPicture);
    vi.mocked(checkMindMapImage).mockResolvedValue(passedMapCheck);

    serveStoredPictures();

    mockImageUploads();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("puts each call of a company's map on its hold, and never another learner's or a staff redraw's", async () => {
    const { organizationId } = await payingCompany();

    const [chapter, lesson, { goal, user }, outsider] = await Promise.all([
      libraryChapterFixture({ title: "Cells" }),
      libraryLessonFixture({ contentStatus: "completed", title: "What a cell is" }),
      companyLearner({ lessonIds: [], organizationId }),
      userFixture(),
    ]);

    const [plan, ownGoal] = await Promise.all([
      db.query.plans.findFirst({ where: { goalId: goal.id } }).then(foundRow),
      goalFixture({ userId: outsider.id }),
      chapterLessonFixture({ chapterId: chapter.id, lessonId: lesson.id, position: 0 }),
    ]);

    await Promise.all([
      planItemFixture({ chapterId: chapter.id, kind: "chapter", planId: plan.id, position: 0 }),
      planFixture({ goalId: ownGoal.id, items: [{ chapterId: chapter.id, kind: "chapter" }] }),
    ]);

    const forCompany = { chapterId: chapter.id, goalId: goal.id, userId: user.id };

    // An earlier try the learner's own plan paid for, before the company did.
    await db
      .insert(tables.usageRecords)
      .values({ kind: "mindMap", targetId: chapter.id, userId: user.id });

    failNextDrawing();

    await expect(askAndDraw(forCompany)).rejects.toThrow("down");

    const hold = foundRow(await db.query.brandHolds.findFirst({ where: { organizationId } }));

    expect(takeCallHolds()).toStrictEqual([hold.id, hold.id]);
    expect(hold.settledAt).not.toBeNull();
    await expect(getBillPeriod(organizationId)).resolves.toMatchObject({ reservedMicros: 0n });

    failNextDrawing();

    await expect(
      askAndDraw({ chapterId: chapter.id, goalId: ownGoal.id, userId: outsider.id }),
    ).rejects.toThrow("down");

    expect(takeCallHolds()).toStrictEqual([null]);

    vi.mocked(checkMindMapImage).mockResolvedValueOnce(failedMapCheck);

    await expect(askAndDraw(forCompany)).resolves.toStrictEqual({ hasImage: true });
    expect(takeCallHolds()).toStrictEqual([hold.id, hold.id, hold.id, hold.id]);

    await db
      .update(tables.chapterMindMaps)
      .set({ redrawOwedAt: new Date() })
      .where(eq(tables.chapterMindMaps.chapterId, chapter.id));

    await chapterMindMapWorkflow({ chapterId: chapter.id, redraw: true });

    expect(new Set(takeCallHolds())).toStrictEqual(new Set([null]));
  });

  it("puts an employee's map on their company's bill, again for a second try, and on nobody's once its month is full", async () => {
    const company = await payingTeam({ limit: 1 });

    const [{ organizationId, user }, outsider, chapter, lesson] = await Promise.all([
      coveredLearner({ company }),
      userFixture(),
      libraryChapterFixture({ title: "Formulas" }),
      libraryLessonFixture({ contentStatus: "completed", title: "What a formula is" }),
    ]);

    await chapterLessonFixture({ chapterId: chapter.id, lessonId: lesson.id, position: 0 });

    const studyAlone = async (userId: string) => {
      const goal = await goalFixture({ userId });
      await planFixture({ goalId: goal.id, items: [{ chapterId: chapter.id, kind: "chapter" }] });
      return { chapterId: chapter.id, goalId: goal.id, userId };
    };

    const [employee, stranger] = [await studyAlone(user.id), await studyAlone(outsider.id)];

    vi.mocked(generateMindMapStructure).mockImplementation(async ({ analytics }) => {
      await (analytics?.holdId && spendOn(analytics.holdId, 20_000));
      return taskResult(structure);
    });

    vi.mocked(checkMindMapImage).mockImplementation(async ({ analytics }) => {
      await (analytics?.holdId && spendOn(analytics.holdId, 5000));
      return passedMapCheck;
    });

    failNextDrawing();

    await expect(askAndDraw(employee)).rejects.toThrow("down");
    await expect(listCharges(organizationId)).resolves.toStrictEqual([]);

    const [first] = await findOwnHolds(user.id);

    expect(first).toMatchObject({ organizationId, settledAt: expect.any(Date) });
    expect(takeCallHolds()).toStrictEqual([first?.id, first?.id]);
    await expect(readMonth(organizationId)).resolves.toMatchObject({ reservedMicros: 0n });

    failNextDrawing();

    await expect(askAndDraw(stranger)).rejects.toThrow("down");

    expect(takeCallHolds()).toStrictEqual([null]);

    await askAndDraw(employee);
    const [, second] = await findOwnHolds(user.id);

    expect(second).toMatchObject({ organizationId, settledAt: expect.any(Date) });
    expect(new Set(takeCallHolds())).toStrictEqual(new Set([second?.id]));

    // The try that failed wrote the outline, which this one draws.
    await expect(listCharges(organizationId)).resolves.toMatchObject([
      { amountMicros: 5000n, work: "newLesson" },
    ]);

    await spendOn(second?.id ?? "", 1_000_000);

    const next = await libraryChapterFixture({ title: "Charts" });
    await chapterLessonFixture({ chapterId: next.id, lessonId: lesson.id, position: 0 });
    const plan = foundRow(await db.query.plans.findFirst({ where: { goalId: employee.goalId } }));
    await planItemFixture({ chapterId: next.id, kind: "chapter", planId: plan.id, position: 9 });

    await askAndDraw({ ...employee, chapterId: next.id });

    expect(new Set(takeCallHolds())).toStrictEqual(new Set([null]));
    await expect(findOwnHolds(user.id)).resolves.toHaveLength(2);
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

      await expect(readMap(chapter.id)).resolves.toMatchObject({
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

    expect({ afterEnd, drawsWhileLive, row: await readMap(chapter.id), whileLive }).toMatchObject({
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
      const held = await readMap(chapter.id);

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

    await expect(readMap(chapter.id)).resolves.toMatchObject({ status: "failed" });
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
      await expect(readMap(chapter.id)).resolves.toMatchObject({
        imageUrl: expect.any(String),
        status: "completed",
      });

      expect(image.data.byteLength).toBeGreaterThan(0);

      return passedMapCheck;
    });

    await expect(chapterMindMapWorkflow({ chapterId: chapter.id })).resolves.toStrictEqual({
      hasImage: true,
    });

    expect(checkMindMapImage).toHaveBeenCalledOnce();
    expect(generateMindMapImage).toHaveBeenCalledOnce();

    await expect(readMap(chapter.id)).resolves.toMatchObject({
      imageModel: imageProvenance.model,
      runId: "test-run-id",
      status: "completed",
      structure,
    });
  });

  it("draws the picture again when its check finds mistakes, and shows the redraw only once it passed", async () => {
    const chapter = await claimedChapter();
    const shown = answerChecks(() => readMap(chapter.id), [failedMapCheck, passedMapCheck]);

    await expect(chapterMindMapWorkflow({ chapterId: chapter.id })).resolves.toStrictEqual({
      hasImage: true,
    });

    expect(vi.mocked(generateMindMapImage).mock.calls[1]?.[0]).toMatchObject({
      corrections: failedMapCheck.data.problems,
    });

    const [first, duringSecondCheck] = shown;

    const map = await readMap(chapter.id);

    expect(duringSecondCheck).toBe(first);
    expect(map.imageUrl).not.toBe(first);
    expect(map).toMatchObject({ imageCheckedAt: expect.any(Date), status: "completed" });
  });

  it("replaces a picture that has one wrong word with a redraw that has none", async () => {
    const chapter = await claimedChapter();
    const shown = answerChecks(() => readMap(chapter.id), [slipMapCheck, passedMapCheck]);

    await chapterMindMapWorkflow({ chapterId: chapter.id });

    expect(vi.mocked(generateMindMapImage).mock.calls[1]?.[0]).toMatchObject({
      corrections: slipMapCheck.data.problems,
    });

    const map = await readMap(chapter.id);

    expect(map.imageUrl).not.toBe(shown[0]);
    expect(map).toMatchObject({ imageCheckedAt: expect.any(Date), status: "completed" });
  });

  it.each([
    { name: "has as many wrong words", second: slipMapCheck },
    { name: "fails its check", second: failedMapCheck },
    { name: "can't be checked", second: new Error("check failed") },
  ])("keeps a picture that passed when its redraw $name", async ({ second }) => {
    const chapter = await claimedChapter();
    const shown = answerChecks(() => readMap(chapter.id), [slipMapCheck, second]);

    await expect(chapterMindMapWorkflow({ chapterId: chapter.id })).resolves.toStrictEqual({
      hasImage: true,
    });

    expect(generateMindMapImage).toHaveBeenCalledTimes(2);

    await expect(readMap(chapter.id)).resolves.toMatchObject({
      imageCheckedAt: expect.any(Date),
      imageUrl: shown[0],
      status: "completed",
    });
  });

  it("keeps a picture that passed when its redraw can't be drawn", async () => {
    const chapter = await claimedChapter();
    const shown = answerChecks(() => readMap(chapter.id), [slipMapCheck]);

    vi.mocked(generateMindMapImage)
      .mockResolvedValueOnce(drawnPicture)
      .mockRejectedValueOnce(new Error("draw failed"));

    await expect(chapterMindMapWorkflow({ chapterId: chapter.id })).resolves.toStrictEqual({
      hasImage: true,
    });

    await expect(readMap(chapter.id)).resolves.toMatchObject({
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

    await expect(readMap(chapter.id)).resolves.toMatchObject({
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

    await expect(readMap(chapter.id)).resolves.toMatchObject({ status: "failed", structure });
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

    await expect(readMap(chapter.id)).resolves.toMatchObject({ imageUrl: null, status: "failed" });
  });

  it("keeps the shown map when its check can't run", async () => {
    const chapter = await claimedChapter();
    vi.mocked(checkMindMapImage).mockRejectedValue(new Error("The reader is down."));

    await expect(chapterMindMapWorkflow({ chapterId: chapter.id })).rejects.toThrow(
      "The reader is down.",
    );

    await expect(readMap(chapter.id)).resolves.toMatchObject({
      imageUrl: expect.any(String),
      status: "completed",
    });
  });
});
