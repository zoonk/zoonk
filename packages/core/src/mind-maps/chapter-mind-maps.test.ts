import { randomUUID } from "node:crypto";
import { put } from "@vercel/blob";
import { checkMindMapImage } from "@zoonk/ai/tasks/mind-maps/mind-map-check";
import { generateMindMapImage } from "@zoonk/ai/tasks/mind-maps/mind-map-image";
import { type MindMapStructure } from "@zoonk/ai/tasks/mind-maps/mind-map-schema";
import { generateMindMapStructure } from "@zoonk/ai/tasks/mind-maps/mind-map-structure";
import { type Filter, type SQL, db, eq, foundRow, matching, tables } from "@zoonk/db";
import {
  chapterLessonFixture,
  libraryLessonFixture,
} from "@zoonk/testing/fixtures/library-lessons";
import { libraryStepFixture } from "@zoonk/testing/fixtures/library-steps";
import { usageRecordsFixture } from "@zoonk/testing/fixtures/usage";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { asAnotherRequest } from "@zoonk/testing/one-connection-per-transaction";
import { taskResult } from "@zoonk/testing/task-result";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { serveStoredFile, storeBlobUploads } from "../_test-utils/blob-uploads";
import { mockGuestSession, mockSession } from "../_test-utils/mock-session";
import { signInLearner } from "../_test-utils/sign-in-learner";
import { signInStaffWithPasskey } from "../_test-utils/staff-approval";
import {
  approve,
  proposeFix,
  proposedFix,
  revertFix,
  signInProposer,
} from "../content-fixes/_test-utils/content-fix-steps";
import { getEstimatedCostMicros } from "../entitlements/limits";
import { listFollowUps } from "../follow-ups/follow-up-rows";
import { drawTestImage } from "../library/media/_test-utils/image-mocks";
import { signedInCourseGoal } from "../view-models/_test-utils/course-goal";
import {
  checkChapterMindMapImage,
  claimChapterMindMapRedraw,
  drawChapterMindMap,
  failChapterMindMap,
  finishChapterMindMapRedraw,
  holdChapterMindMap,
  listOwedMindMapRedraws,
  removeChapterMindMapImage,
  showChapterMindMap,
  writeChapterMindMapStructure,
} from "./chapter-mind-map-generation";
import { settleFinishedChapters } from "./finished-chapters";
import { getChapterMindMap } from "./get-chapter-mind-map";
import { listGoalMindMaps } from "./list-goal-mind-maps";
import { type MapRun } from "./map-run";
import { releaseEndedMaps } from "./release-ended-maps";
import { requestChapterMindMap, requestChapterMindMapFor } from "./request-chapter-mind-map";

const structure: MindMapStructure = {
  branches: [
    {
      drawing: "an atom",
      explanation: "Everything is made of tiny atoms.",
      points: ["Too small to see"],
      title: "Atoms",
    },
    {
      drawing: "a nucleus",
      explanation: "The heavy center of an atom.",
      points: ["Holds protons"],
      title: "Nucleus",
    },
    {
      drawing: "an electron",
      explanation: "Light charges around the nucleus.",
      points: ["Negative charge"],
      title: "Electrons",
    },
  ],
  centralIdea: "Matter is made of atoms with a nucleus and electrons.",
  comparison: null,
  summary: "Atoms have a heavy nucleus and light electrons.",
  title: "The very small world",
};

const { provenance } = taskResult(null, { model: "anthropic/claude-haiku-5.5" });

const passed = {
  data: { missing: [], passed: true, problems: [], transcript: [], unknown: [] },
  provenance,
};

const failed = {
  data: {
    missing: [],
    passed: false,
    problems: ["words that aren't in the map's text: 'atmos'"],
    transcript: ["Atmos"],
    unknown: ["atmos"],
  },
  provenance,
};

async function finishedChapter({ written = true }: { written?: boolean } = {}) {
  const fixture = await signedInCourseGoal({ statuses: ["done", "done", "todo", "todo"] });
  const [finished, current] = fixture.chapters;
  const firstLessons = fixture.lessons.slice(0, 2);

  if (written) {
    await Promise.all([
      db
        .update(tables.lessons)
        .set({ contentStatus: "completed", summary: { ideas: [{ text: "Atoms are tiny." }] } })
        .where(matching.lessons({ id: { in: firstLessons.map((lesson) => lesson.id) } })),
      libraryStepFixture({
        content: { text: "Everything around you is made of atoms.", title: "Atoms" },
        kind: "explanation",
        lessonId: firstLessons[0]?.id ?? "",
        position: 0,
      }),
    ]);
  }

  return { ...fixture, current: current?.id ?? "", finished: finished?.id ?? "" };
}

function byId(a: string | undefined = "", b: string | undefined = "") {
  return a.localeCompare(b);
}

function runAnalytics() {
  return { runId: `run-${randomUUID()}` };
}

function runsAlive(...runIds: string[]) {
  const alive = new Set(runIds);

  return { alive, isRunActive: async (runId: string) => alive.has(runId) };
}

async function drawnSharedMap() {
  const { finished, goal, user } = await finishedChapter();
  const analytics = runAnalytics();
  await requestChapterMindMap({ chapterId: finished, goalId: goal.id });
  await holdChapterMindMap({ chapterId: finished, runId: analytics.runId });
  await writeChapterMindMapStructure({ analytics, chapterId: finished });
  const drawn = await drawChapterMindMap({ analytics, chapterId: finished });
  await showChapterMindMap({ chapterId: finished, drawn, runId: analytics.runId });

  const map = foundRow(
    await db.query.chapterMindMaps.findFirst({ where: { chapterId: finished } }),
  );

  return { analytics, finished, goal, map, user };
}

function titleFix(mapId: string, title = "Corrected outline") {
  return {
    changes: [{ id: mapId, model: "ChapterMindMap", set: { structure: { ...structure, title } } }],
    reason: "Fix the map title.",
  };
}

async function applyTitleFix(mapId: string, title?: string) {
  await signInProposer();
  const fix = await proposeFix(titleFix(mapId, title));

  const approver = await signInStaffWithPasskey();
  await approve({ fixId: fix.id, key: approver.key });
  return fix;
}

describe("chapter mind maps", () => {
  let readStoredFile: ReturnType<typeof serveStoredFile>;

  beforeEach(async () => {
    const image = new Uint8Array(await drawTestImage());

    vi.mocked(generateMindMapStructure).mockResolvedValue(
      taskResult(structure, { model: "anthropic/claude-haiku-5.5" }),
    );

    vi.mocked(generateMindMapImage).mockResolvedValue({
      data: { image, mediaType: "image/webp" },
      prompt: "",
      provenance: { ...provenance, model: "openai/gpt-image-2.5-flare" },
    });

    vi.mocked(checkMindMapImage).mockResolvedValue(passed);

    storeBlobUploads();
    readStoredFile = serveStoredFile({ data: image, mediaType: "image/webp" });
  });

  it("lets only the new token holder take over the previous drawing", async () => {
    const { finished: chapterId } = await finishedChapter();
    vi.stubGlobal("zoonkMapRunReader", async () => "new");

    await db
      .insert(tables.chapterMindMaps)
      .values({ chapterId, language: "en", runId: "old", status: "running", structure });

    await expect(holdChapterMindMap({ chapterId, runId: "new" })).resolves.toBe(true);
    await expect(holdChapterMindMap({ chapterId, runId: "old" })).resolves.toBe(false);

    await failChapterMindMap({ chapterId, runId: "old" });
    await showChapterMindMap({ chapterId, drawn: null, runId: "new" });

    await expect(getChapterMindMap({ chapterId })).resolves.toMatchObject({
      mindMap: { status: "ready" },
    });
  });

  it("keeps pending launches but releases abandoned drawings without a second request", async () => {
    const { goal, chapters, user } = await signedInCourseGoal();
    const where = { chapterId: chapters[0]!.id } satisfies Filter<"chapterMindMaps">;
    const first = { ...where, goalId: goal.id, userId: user.id };

    // The sweep reads the maps of every test file running beside this one, so only this run ended.
    vi.stubGlobal("zoonkMapRunReader", async (map: MapRun) =>
      map.id === where.chapterId ? null : "live",
    );

    await requestChapterMindMapFor(first);
    await releaseEndedMaps();

    await expect(db.query.chapterMindMaps.findFirst({ where })).resolves.toMatchObject({
      status: "running",
    });

    await db
      .update(tables.followUps)
      .set({ failedAt: new Date() })
      .where(eq(tables.followUps.userId, first.userId));

    await releaseEndedMaps();

    await expect(db.query.chapterMindMaps.findFirst({ where })).resolves.toMatchObject({
      status: "failed",
    });
  });

  it("offers a map for every chapter of the plan, with the lessons it writes first, to its own learner", async () => {
    const { current, finished, goal } = await finishedChapter({ written: false });

    await expect(getChapterMindMap({ chapterId: current })).resolves.toMatchObject({
      mindMap: { image: null, lessonsToWrite: 2, outline: null, position: 2, status: "available" },
      status: "ready",
    });

    await expect(getChapterMindMap({ chapterId: finished })).resolves.toMatchObject({
      mindMap: { lessonsToWrite: 2, status: "available" },
    });

    await db
      .update(tables.lessons)
      .set({ contentStatus: "completed" })
      .where(matching.lessons({ chapters: { chapterId: finished } }));

    await expect(getChapterMindMap({ chapterId: finished })).resolves.toStrictEqual({
      mindMap: {
        chapterId: finished,
        image: null,
        lessonsToWrite: 0,
        outline: null,
        position: 1,
        saved: false,
        status: "available",
        title: "The very small world",
      },
      status: "ready",
    });

    await signInLearner();

    await expect(
      getChapterMindMap({ chapterId: finished, goalId: goal.id }),
    ).resolves.toStrictEqual({ status: "notFound" });

    await expect(
      requestChapterMindMap({ chapterId: finished, goalId: goal.id }),
    ).resolves.toStrictEqual({ status: "notFound" });

    mockSession(null);

    await expect(getChapterMindMap({ chapterId: finished })).resolves.toStrictEqual({
      status: "unauthorized",
    });
  });

  it("counts a new map toward the learner's mind map limits once, and a second ask joins the run", async () => {
    const { finished, goal, user } = await finishedChapter();

    await expect(
      requestChapterMindMap({ chapterId: finished, goalId: goal.id }),
    ).resolves.toStrictEqual({ generationId: null, status: "drawing" });

    await expect(
      db.query.chapterMindMaps.findFirst({ where: { chapterId: finished } }).then(foundRow),
    ).resolves.toMatchObject({ language: "en", status: "running" });

    await expect(
      requestChapterMindMap({ chapterId: finished, goalId: goal.id }),
    ).resolves.toStrictEqual({ generationId: null, status: "drawing" });

    await expect(getChapterMindMap({ chapterId: finished })).resolves.toMatchObject({
      mindMap: { status: "drawing" },
    });

    await expect(
      db.query.usageRecords.findMany({ columns: { targetId: true }, where: { userId: user.id } }),
    ).resolves.toStrictEqual([{ targetId: finished }]);
  });

  it("owes the run of a map it admits in the admitting write, so a run that never starts stays owed", async () => {
    const { finished, goal, user } = await finishedChapter();

    await requestChapterMindMap({ chapterId: finished, goalId: goal.id });

    await expect(
      db.query.followUps.findMany({
        columns: { input: true, kind: true },
        where: { userId: user.id },
      }),
    ).resolves.toMatchObject([
      {
        input: {
          chapterId: finished,
          goalId: goal.id,
          launch: {
            analytics: { distinctId: user.id, goalId: goal.id },
            forExam: false,
            lessonIds: [],
          },
        },
        kind: "makeChapterMindMap",
      },
    ]);
  });

  it("keeps a tapped map's owed run when a finish that read the map before the tap owes it again", async () => {
    const { finished, goal, user } = await finishedChapter();

    const items = await db.query.planItems.findMany({
      columns: { id: true },
      where: { chapterId: finished, plan: { goalId: goal.id } },
    });

    await db.transaction(async (tx) => {
      const readsBeforeTheTap = new Proxy(tx, {
        get(target, property, receiver) {
          if (property !== "execute") {
            return Reflect.get(target, property, receiver) as unknown;
          }

          return async (query: SQL) => {
            const read = await target.execute(query);

            await asAnotherRequest(() =>
              requestChapterMindMap({ chapterId: finished, goalId: goal.id }),
            );

            return read;
          };
        },
      });

      await settleFinishedChapters(readsBeforeTheTap, {
        planItemIds: items.map((item) => item.id),
        userId: user.id,
      });
    });

    const owed = await db.query.followUps.findMany({
      columns: { input: true },
      where: { kind: "makeChapterMindMap", userId: user.id },
    });

    expect(owed).toContainEqual({
      input: expect.objectContaining({ chapterId: finished, launch: expect.any(Object) }),
    });
  });

  it("dates a new map's row with the instants the app's own writes store, whatever the database's time zone", async () => {
    const { finished, goal } = await finishedChapter();
    const before = Date.now();

    await requestChapterMindMap({ chapterId: finished, goalId: goal.id });

    const after = Date.now();

    const row = foundRow(
      await db.query.chapterMindMaps.findFirst({
        columns: { createdAt: true, updatedAt: true },
        where: { chapterId: finished },
      }),
    );

    for (const instant of [row.createdAt, row.updatedAt]) {
      expect(instant.getTime()).toBeGreaterThanOrEqual(before);
      expect(instant.getTime()).toBeLessThanOrEqual(after);
    }
  });

  it("counts explicitly requested map lessons while promoting an existing preparation without charging generation twice", async () => {
    const { current, goal, lessons, user } = await finishedChapter();
    const preparedLesson = lessons[2];

    if (!preparedLesson) {
      throw new Error("Missing preparation fixture");
    }

    await db
      .insert(tables.usageRecords)
      .values({
        costMicros: 200_000,
        countedAt: null,
        generated: true,
        kind: "lessonStart",
        targetId: preparedLesson.id,
        userId: user.id,
      });

    const before = new Date();

    await expect(
      requestChapterMindMap({ chapterId: current, goalId: goal.id }),
    ).resolves.toMatchObject({ status: "writingLessons" });

    const rows = await db.query.usageRecords.findMany({
      where: { kind: "lessonStart", userId: user.id },
    });

    expect(rows).toHaveLength(2);
    expect(rows.every((row) => row.countedAt !== null && row.countedAt >= before)).toBe(true);
    expect(rows.find((row) => row.targetId === preparedLesson.id)?.costMicros).toBe(200_000);
  });

  it("counts a plain start for a map that joins another learner's pending lesson", async () => {
    const { current, goal, lessons, user } = await finishedChapter();
    const writer = await userFixture();
    const targetId = lessons[2]!.id;

    await db
      .insert(tables.usageRecords)
      .values({
        costMicros: 200_000,
        generated: true,
        kind: "lessonStart",
        targetId,
        userId: writer.id,
      });

    await expect(
      requestChapterMindMap({ chapterId: current, goalId: goal.id }),
    ).resolves.toMatchObject({ status: "writingLessons" });

    await expect(
      db.query.usageRecords.findFirst({ where: { targetId, userId: user.id } }).then(foundRow),
    ).resolves.toMatchObject({ costMicros: 0, countedAt: expect.any(Date), generated: false });
  });

  it("spends again for a played lesson a map has to write again, without a second start", async () => {
    const { current, goal, lessons, user } = await finishedChapter();
    const targetId = lessons[2]!.id;

    await db
      .insert(tables.usageRecords)
      .values({
        costMicros: 200_000,
        countedAt: new Date(),
        kind: "lessonStart",
        targetId,
        userId: user.id,
      });

    await requestChapterMindMap({ chapterId: current, goalId: goal.id });

    const rows = await db.query.usageRecords.findMany({
      columns: { costMicros: true, generated: true, releasedAt: true, targetId: true },
      where: { kind: "lessonStart", userId: user.id },
    });

    expect(rows).toHaveLength(3);
    expect(rows.find((row) => row.targetId === targetId)).toMatchObject({ generated: true });

    expect(rows.filter((row) => row.releasedAt)).toStrictEqual([
      {
        costMicros: 200_000,
        generated: true,
        releasedAt: expect.any(Date),
        targetId: expect.any(String),
      },
    ]);
  });

  it("refuses a guest a map that writes a played lesson again and another new one", async () => {
    const { current, goal, lessons, user } = await finishedChapter();

    await Promise.all([
      db.update(tables.users).set({ isAnonymous: true }).where(eq(tables.users.id, user.id)),
      db
        .insert(tables.usageRecords)
        .values({
          countedAt: new Date(),
          kind: "lessonStart",
          targetId: lessons[2]!.id,
          userId: user.id,
        }),
    ]);

    mockGuestSession(user.id);

    await expect(
      requestChapterMindMap({ chapterId: current, goalId: goal.id }),
    ).resolves.toMatchObject({
      decision: { limit: { resource: "generatedLessons" }, status: "limitReached" },
      status: "refused",
    });

    await expect(
      db.$count(tables.usageRecords, eq(tables.usageRecords.userId, user.id)),
    ).resolves.toBe(1);
  });

  it("claims the map and each lesson it writes first together, or none of them", async () => {
    const { current, goal, lessons, user } = await finishedChapter();
    const [writing, unstarted] = lessons.slice(2).map((lesson) => lesson.id);

    const setAside = await libraryLessonFixture({
      contentStatus: "failed",
      setAsideAt: new Date(),
      title: "Set aside",
    });

    await chapterLessonFixture({ chapterId: current, lessonId: setAside.id, position: 2 });

    const claimedAt = new Date();

    await usageRecordsFixture({
      count: 19,
      createdAt: claimedAt,
      generated: true,

      userId: user.id,
    });

    await expect(
      requestChapterMindMap({ chapterId: current, goalId: goal.id }),
    ).resolves.toStrictEqual({
      decision: {
        limit: {
          availableAt: new Date(claimedAt.getTime() + 30 * 24 * 60 * 60 * 1000),
          limit: 20,
          period: "rolling30Days",
          resource: "chapterLessons",
          tier: "free",
        },
        status: "limitReached",
      },
      status: "refused",
    });

    await expect(
      db.$count(tables.usageRecords, eq(tables.usageRecords.userId, user.id)),
    ).resolves.toBe(19);

    await expect(
      db.$count(tables.chapterMindMaps, eq(tables.chapterMindMaps.chapterId, current)),
    ).resolves.toBe(0);

    await db.delete(tables.usageRecords).where(eq(tables.usageRecords.userId, user.id));

    // A run that died can leave a lesson stored as being written; the map's run may write it.
    await db
      .update(tables.lessons)
      .set({ contentRunId: "abandoned-run", contentStatus: "running" })
      .where(eq(tables.lessons.id, foundRow([writing])));

    await expect(
      requestChapterMindMap({ chapterId: current, goalId: goal.id }),
    ).resolves.toStrictEqual({ generationId: null, status: "writingLessons" });

    const [owed] = await listFollowUps(user.id);

    expect(owed).toMatchObject({ input: { launch: { forExam: false } } });

    expect(
      owed?.kind === "makeChapterMindMap" && owed.input.launch?.lessonIds.toSorted(byId),
    ).toStrictEqual([writing, unstarted].toSorted(byId));

    const claimed = await db.query.usageRecords.findMany({
      columns: { generated: true, kind: true, targetId: true },
      where: { userId: user.id },
    });

    expect(
      claimed.map((claim) => `${claim.kind}:${claim.targetId}:${claim.generated}`).toSorted(byId),
    ).toStrictEqual(
      [
        `lessonStart:${unstarted}:true`,
        `lessonStart:${writing}:true`,
        `mindMap:${current}:true`,
      ].toSorted(byId),
    );

    await expect(getChapterMindMap({ chapterId: current })).resolves.toMatchObject({
      mindMap: { lessonsToWrite: 2, status: "writingLessons" },
    });

    await expect(
      requestChapterMindMap({ chapterId: current, goalId: goal.id }),
    ).resolves.toStrictEqual({ generationId: null, status: "writingLessons" });
  });

  it("asks for an owed map with the learner's own admission, and leaves it when refused", async () => {
    const { finished, goal, user } = await finishedChapter();
    const owed = { chapterId: finished, goalId: goal.id, userId: user.id };

    await usageRecordsFixture({ count: 3, generated: true, kind: "mindMap", userId: user.id });

    await expect(requestChapterMindMapFor(owed)).resolves.toMatchObject({ status: "refused" });

    await expect(
      db.$count(tables.chapterMindMaps, eq(tables.chapterMindMaps.chapterId, finished)),
    ).resolves.toBe(0);

    await expect(db.$count(tables.followUps, eq(tables.followUps.userId, user.id))).resolves.toBe(
      0,
    );

    await db.delete(tables.usageRecords).where(eq(tables.usageRecords.userId, user.id));

    await expect(requestChapterMindMapFor(owed)).resolves.toStrictEqual({
      generationId: null,
      status: "drawing",
    });

    await expect(listFollowUps(user.id)).resolves.toMatchObject([
      {
        input: {
          launch: {
            analytics: { distinctId: user.id, goalId: goal.id, platform: null },
            lessonIds: [],
          },
        },
      },
    ]);

    await expect(requestChapterMindMapFor(owed)).resolves.toStrictEqual({
      generationId: null,
      status: "drawing",
    });

    await expect(
      db.query.usageRecords.findMany({ columns: { targetId: true }, where: { userId: user.id } }),
    ).resolves.toStrictEqual([{ targetId: finished }]);
  });

  it("keeps the corrected outline ready and uncharged while one shared redraw owns the map", async () => {
    const { finished, goal, map, user } = await drawnSharedMap();

    await db.delete(tables.followUps).where(eq(tables.followUps.userId, user.id));
    await db.delete(tables.usageRecords).where(eq(tables.usageRecords.userId, user.id));

    const before = await getChapterMindMap({ chapterId: finished });

    const usedBefore = await db.$count(
      tables.usageRecords,
      eq(tables.usageRecords.userId, user.id),
    );

    await signInProposer();
    const fix = await proposeFix(titleFix(map.id));
    const approver = await signInStaffWithPasskey();
    const decided = await approve({ fixId: fix.id, key: approver.key });

    mockSession(user.id);
    const after = await getChapterMindMap({ chapterId: finished });
    const asked = await requestChapterMindMap({ chapterId: finished, goalId: goal.id });
    const usedAfter = await db.$count(tables.usageRecords, eq(tables.usageRecords.userId, user.id));

    const rowAfterTap = foundRow(
      await db.query.chapterMindMaps.findFirst({ where: { id: map.id } }),
    );

    const { isRunActive } = runsAlive("redraw-run", "other-run");

    await expect(
      claimChapterMindMapRedraw({ chapterId: finished, isRunActive, runId: "redraw-run" }),
    ).resolves.toBe(true);

    const owners = await Promise.all(
      ["redraw-run", "other-run"].map((runId) =>
        claimChapterMindMapRedraw({ chapterId: finished, isRunActive, runId }),
      ),
    );

    expect(owners.filter(Boolean)).toHaveLength(1);

    const winner = owners[0] ? "redraw-run" : "other-run";

    await expect(
      writeChapterMindMapStructure({ analytics: { runId: "learner-run" }, chapterId: finished }),
    ).resolves.toBe(false);

    await expect(
      requestChapterMindMap({ chapterId: finished, goalId: goal.id }),
    ).resolves.toStrictEqual({ status: "ready" });

    await failChapterMindMap({ chapterId: finished, runId: winner });

    const rowAfterFail = foundRow(
      await db.query.chapterMindMaps.findFirst({ where: { id: map.id } }),
    );

    await signInProposer();
    const reverted = await revertFix({ fixId: fix.id, reason: "Put it back." });

    expect({
      asked,
      decided: "fix" in decided ? decided.fix?.status : decided.status,
      reverted: reverted.status === "proposed" ? "proposed" : reverted,
      rowAfterFail: rowAfterFail.status,
      rowAfterTap: rowAfterTap.status,
      statusAfterFix: "mindMap" in after ? after.mindMap.status : after.status,
      statusBefore: "mindMap" in before ? before.mindMap.status : before.status,
      usedAfter,
      usedBefore,
    }).toStrictEqual({
      asked: { status: "ready" },
      decided: "applied",
      reverted: "proposed",
      rowAfterFail: "completed",
      rowAfterTap: "completed",
      statusAfterFix: "ready",
      statusBefore: "ready",
      usedAfter: 0,
      usedBefore: 0,
    });
  });

  it("takes over an owed redraw only once the run that owns it ended, and keeps staff waiting until then", async () => {
    const { finished, map } = await drawnSharedMap();
    const fix = await applyTitleFix(map.id);
    const { alive, isRunActive } = runsAlive("dead-run", "retry-run");

    await claimChapterMindMapRedraw({ chapterId: finished, isRunActive, runId: "dead-run" });

    await db
      .update(tables.chapterMindMaps)
      .set({ updatedAt: new Date(Date.now() - MS_PER_DAY) })
      .where(eq(tables.chapterMindMaps.id, map.id));

    const whileLive = await claimChapterMindMapRedraw({
      chapterId: finished,
      isRunActive,
      runId: "retry-run",
    });

    await signInProposer();
    const revertWhileLive = await revertFix({ fixId: fix.id, reason: "Put it back." });

    alive.delete("dead-run");
    const owed = await listOwedMindMapRedraws();

    const afterEnd = await claimChapterMindMapRedraw({
      chapterId: finished,
      isRunActive,
      runId: "retry-run",
    });

    const other = await claimChapterMindMapRedraw({
      chapterId: finished,
      isRunActive,
      runId: "other-run",
    });

    await finishChapterMindMapRedraw({ chapterId: finished, runId: "retry-run" });
    const revertAfterEnd = await revertFix({ fixId: fix.id, reason: "Put it back." });

    expect({
      afterEnd,
      other,
      owed,
      revertAfterEnd: revertAfterEnd.status,
      revertWhileLive,
      whileLive,
    }).toStrictEqual({
      afterEnd: true,
      other: false,
      owed: expect.arrayContaining([finished]),
      revertAfterEnd: "proposed",
      revertWhileLive: {
        message: expect.stringContaining("Wait for the current mind-map run"),
        status: "invalid",
      },
      whileLive: false,
    });
  });

  it("gives up a redraw whose runs keep dying, keeping the corrected outline until a later fix owes one again", async () => {
    const { finished, map } = await drawnSharedMap();
    await applyTitleFix(map.id);
    const { isRunActive } = runsAlive();

    const claims = [];

    for (const runId of ["first-run", "second-run", "third-run", "fourth-run"]) {
      // oxlint-disable-next-line no-await-in-loop -- each run claims after the one before it died
      claims.push(await claimChapterMindMapRedraw({ chapterId: finished, isRunActive, runId }));
    }

    const exhausted = foundRow(await db.query.chapterMindMaps.findFirst({ where: { id: map.id } }));
    const owedAfterExhausted = await listOwedMindMapRedraws();

    await applyTitleFix(map.id, "Corrected again");

    expect({
      claims,
      exhausted,
      owedAfterExhausted,
      owedAfterFix: await listOwedMindMapRedraws(),
      reclaimed: await claimChapterMindMapRedraw({
        chapterId: finished,
        isRunActive,
        runId: "fifth-run",
      }),
    }).toMatchObject({
      claims: [true, true, true, false],
      exhausted: {
        imageUrl: null,
        redrawOwedAt: null,
        status: "completed",
        structure: { ...structure, title: "Corrected outline" },
      },
      owedAfterExhausted: expect.not.arrayContaining([finished]),
      owedAfterFix: expect.arrayContaining([finished]),
      reclaimed: true,
    });
  });

  it("keeps the redraw owed when a fix lands while the learner's run checks its picture", async () => {
    const { analytics, finished, map } = await drawnSharedMap();
    vi.mocked(checkMindMapImage).mockResolvedValueOnce(failed);
    const first = await checkChapterMindMapImage({ analytics, chapterId: finished });
    await applyTitleFix(map.id);

    const redrawn = await drawChapterMindMap({
      analytics,
      chapterId: finished,
      corrections: first.problems,
    });

    await showChapterMindMap({ chapterId: finished, drawn: redrawn, runId: analytics.runId });

    await expect(
      db.query.chapterMindMaps.findFirst({ where: { id: map.id } }).then(foundRow),
    ).resolves.toMatchObject({ status: "completed" });

    await expect(
      claimChapterMindMapRedraw({
        chapterId: finished,
        isRunActive: runsAlive(analytics.runId).isRunActive,
        runId: "redraw-run",
      }),
    ).resolves.toBe(true);
  });

  it("puts the old outline and its picture back when a map fix is reverted, owing no redraw", async () => {
    const { finished, map } = await drawnSharedMap();
    const fix = await applyTitleFix(map.id);

    await signInProposer();
    const revert = proposedFix(await revertFix({ fixId: fix.id, reason: "Put it back." }));
    const approver = await signInStaffWithPasskey();
    const decided = await approve({ fixId: revert.id, key: approver.key });

    expect({
      decided: "fix" in decided ? decided.fix?.status : decided.status,
      effects: revert.effects,
      owed: await listOwedMindMapRedraws(),
      row: foundRow(await db.query.chapterMindMaps.findFirst({ where: { id: map.id } })),
    }).toMatchObject({
      decided: "applied",
      effects: [],
      owed: expect.not.arrayContaining([finished]),
      row: {
        imageHeight: map.imageHeight,
        imageModel: map.imageModel,
        imageUrl: map.imageUrl,
        imageWidth: map.imageWidth,
        redrawOwedAt: null,
        status: "completed",
        structure,
        thumbnailUrl: map.thumbnailUrl,
      },
    });
  });

  it("writes and draws the map once, then every learner of the chapter reads it", async () => {
    const { current, finished, goal } = await finishedChapter();
    const analytics = runAnalytics();

    await requestChapterMindMap({ chapterId: finished, goalId: goal.id });
    await holdChapterMindMap({ chapterId: finished, runId: analytics.runId });
    await writeChapterMindMapStructure({ analytics, chapterId: finished });

    expect(generateMindMapStructure).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        analytics: expect.objectContaining({ contentScope: "shared", traceId: analytics.runId }),
        chapter: expect.objectContaining({
          language: "en",
          lessons: [
            expect.objectContaining({
              screens: [{ text: "Everything around you is made of atoms.", title: "Atoms" }],
              summary: ["Atoms are tiny."],
            }),
            expect.objectContaining({ screens: [] }),
          ],
          title: "The very small world",
        }),
      }),
    );

    const drawn = await drawChapterMindMap({ analytics, chapterId: finished });

    expect(put).not.toHaveBeenCalled();

    await showChapterMindMap({ chapterId: finished, drawn, runId: analytics.runId });

    expect(
      vi.mocked(put).mock.calls.map(([pathname, , options]) => [options.access, pathname]),
    ).toStrictEqual([
      ["public", "library/mind-maps/mind-map.webp"],
      ["public", "library/mind-maps/mind-map-thumb.webp"],
    ]);

    const result = await getChapterMindMap({ chapterId: finished });
    const mindMap = result.status === "ready" ? result.mindMap : null;

    expect(mindMap?.status).toBe("ready");
    expect(mindMap?.image).toMatchObject({ height: 32, width: 48 });
    expect(mindMap?.image?.thumbnailUrl).toMatch(/mind-map-thumb\.webp/u);

    expect(mindMap?.outline?.branches[0]).toStrictEqual({
      explanation: "Everything is made of tiny atoms.",
      points: ["Too small to see"],
      title: "Atoms",
    });

    await expect(listGoalMindMaps()).resolves.toMatchObject({
      mindMaps: {
        chapters: [
          { chapterId: finished, position: 1, status: "ready", title: "The very small world" },
          { chapterId: current, lessonsToWrite: 2, position: 2, status: "available" },
        ],
        goal: { id: goal.id },
      },
      status: "ready",
    });

    const other = await signedInCourseGoal({ statuses: ["done", "done", "todo", "todo"] });

    await db
      .update(tables.planItems)
      .set({ chapterId: finished })
      .where(
        matching.planItems({ chapterId: foundRow(other.chapters[0]).id, planId: other.plan.id }),
      );

    await expect(
      requestChapterMindMap({ chapterId: finished, goalId: other.goal.id }),
    ).resolves.toStrictEqual({ status: "ready" });

    expect(generateMindMapStructure).toHaveBeenCalledOnce();

    await expect(
      db.$count(tables.usageRecords, eq(tables.usageRecords.userId, other.user.id)),
    ).resolves.toBe(0);
  });

  it("shows the picture before its check, replaces it after a failed one, and keeps the words when the new one fails too", async () => {
    const { finished, goal } = await finishedChapter();
    const analytics = runAnalytics();

    await requestChapterMindMap({ chapterId: finished, goalId: goal.id });
    await holdChapterMindMap({ chapterId: finished, runId: analytics.runId });
    await writeChapterMindMapStructure({ analytics, chapterId: finished });

    await showChapterMindMap({
      chapterId: finished,
      drawn: await drawChapterMindMap({ analytics, chapterId: finished }),
      runId: analytics.runId,
    });

    expect(checkMindMapImage).not.toHaveBeenCalled();

    const shown = await getChapterMindMap({ chapterId: finished });
    const firstUrl = shown.status === "ready" ? shown.mindMap.image?.url : null;

    expect(firstUrl).toMatch(/mind-map\.webp/u);

    vi.mocked(checkMindMapImage).mockResolvedValue(failed);

    await expect(
      checkChapterMindMapImage({ analytics, chapterId: finished }),
    ).resolves.toStrictEqual({
      imageUrl: expect.stringContaining("mind-map.webp"),
      mistakes: failed.data.unknown.length + failed.data.missing.length,
      passed: false,
      problems: failed.data.problems,
    });

    expect(readStoredFile).toHaveBeenCalledWith(expect.stringContaining("mind-map.webp"));

    await showChapterMindMap({
      chapterId: finished,
      drawn: await drawChapterMindMap({
        analytics,
        chapterId: finished,
        corrections: failed.data.problems,
      }),
      runId: analytics.runId,
    });

    expect(vi.mocked(generateMindMapImage).mock.calls[1]?.[0]).toMatchObject({
      corrections: failed.data.problems,
    });

    const replaced = await getChapterMindMap({ chapterId: finished });
    const secondUrl = replaced.status === "ready" ? replaced.mindMap.image?.url : null;

    expect(secondUrl).not.toBe(firstUrl);

    await removeChapterMindMapImage({
      chapterId: finished,
      imageUrl: firstUrl ?? "",
      runId: analytics.runId,
    });

    await expect(getChapterMindMap({ chapterId: finished })).resolves.toMatchObject({
      mindMap: { image: { url: secondUrl } },
    });

    await removeChapterMindMapImage({
      chapterId: finished,
      imageUrl: secondUrl ?? "",
      runId: analytics.runId,
    });

    await expect(getChapterMindMap({ chapterId: finished })).resolves.toMatchObject({
      mindMap: { image: null, outline: { title: "The very small world" }, status: "ready" },
    });

    await expect(
      checkChapterMindMapImage({ analytics, chapterId: finished }),
    ).resolves.toStrictEqual({ imageUrl: null, mistakes: 0, passed: true, problems: [] });
  });

  it("lets the learner ask again after a run failed or stopped", async () => {
    const { finished, goal, user } = await finishedChapter();
    vi.stubGlobal("zoonkMapRunReader", async () => null);
    const started = { generationId: null, status: "drawing" };

    await requestChapterMindMap({ chapterId: finished, goalId: goal.id });
    await db.delete(tables.followUps).where(eq(tables.followUps.userId, user.id));
    await holdChapterMindMap({ chapterId: finished, runId: "another-run" });
    await failChapterMindMap({ chapterId: finished, runId: "another-run" });

    await expect(getChapterMindMap({ chapterId: finished })).resolves.toMatchObject({
      mindMap: { status: "failed" },
    });

    await expect(
      requestChapterMindMap({ chapterId: finished, goalId: goal.id }),
    ).resolves.toStrictEqual(started);

    await db.delete(tables.followUps).where(eq(tables.followUps.userId, user.id));

    await db
      .update(tables.chapterMindMaps)
      .set({ updatedAt: new Date(Date.now() - 11 * 60 * 1000) })
      .where(eq(tables.chapterMindMaps.chapterId, finished));

    await expect(getChapterMindMap({ chapterId: finished })).resolves.toMatchObject({
      mindMap: { status: "failed" },
    });

    await expect(
      requestChapterMindMap({ chapterId: finished, goalId: goal.id }),
    ).resolves.toStrictEqual(started);

    await expect(db.$count(tables.followUps, eq(tables.followUps.userId, user.id))).resolves.toBe(
      1,
    );

    const maps = await db.query.usageRecords.findMany({
      where: { kind: "mindMap", userId: user.id },
    });

    const costMicros = getEstimatedCostMicros({ generated: true, kind: "mindMap" });

    expect(maps.map((map) => map.costMicros)).toStrictEqual([costMicros, costMicros, costMicros]);
    expect(maps.filter((map) => map.releasedAt === null)).toHaveLength(1);
  });
});
