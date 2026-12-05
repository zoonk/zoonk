import { openedStudyDayResponseSchema } from "@/lib/openapi/schemas/open-study-day";
import { todayResponseSchema } from "@/lib/openapi/schemas/today";
import { studyBlockSchema } from "@zoonk/core/sessions/block-view-contract";
import { toDayBlockRef } from "@zoonk/core/sessions/day-block";
import { prisma } from "@zoonk/db";
import { goalFixture, layOutPlanFixture, planItemFixture } from "@zoonk/testing/fixtures/goals";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import { libraryChapterFixture } from "@zoonk/testing/fixtures/library-chapters";
import { chapterLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import {
  studySessionBlockFixture,
  studySessionFixture,
  studySessionPlanFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { countDatabaseStatements } from "@zoonk/testing/statement-counter";
import { MS_PER_SECOND } from "@zoonk/utils/date";
import { NextRequest } from "next/server";
import { afterEach, assert, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { mockSession } from "../../../../../../packages/core/src/_test-utils/mock-session";
import { POST as decideChange } from "../goals/[goalId]/plan/changes/[changeId]/route";
import { PATCH as editGoal } from "../goals/[goalId]/route";
import { POST as setSkipped } from "../goals/[goalId]/study-sessions/block-skips/route";
import { POST as openDay } from "../goals/[goalId]/study-sessions/route";
import { POST as finish } from "../study-sessions/[sessionId]/blocks/[blockId]/completions/route";
import { POST as start } from "../study-sessions/[sessionId]/blocks/[blockId]/starts/route";
import { POST as addExtra } from "../study-sessions/[sessionId]/extra-blocks/route";
import { GET as readToday } from "./route";

vi.mock("@zoonk/core/users/get-session", () => ({ getSession: vi.fn() }));

const SHOWN_DATE = "2026-09-30";
const EVE = new Date(`${SHOWN_DATE}T00:00:00Z`);
const NOW = new Date(`${SHOWN_DATE}T12:00:00Z`);
const FEATURES = { "Zoonk-Client-Features": "other-feature, map-review" };

function request(
  path: string,
  { body, maps = true, method = "POST" }: { body?: object; maps?: boolean; method?: string } = {},
) {
  return new NextRequest(`http://localhost/v1${path}`, {
    ...(body !== undefined && { body: JSON.stringify(body), method }),
    headers: { "content-type": "application/json", ...(maps ? FEATURES : {}) },
  });
}

async function setupEve() {
  const user = await userFixture();

  const goal = await goalFixture({
    createdAt: new Date("2026-08-02T12:00:00Z"),
    dailyMinutes: 30,
    details: { placementDeclined: true },
    kind: "exam",
    targetDate: new Date("2026-10-01T00:00:00Z"),
    timezone: "UTC",
    userId: user.id,
  });

  const [{ lessons, plan, planItems }, chapter] = await Promise.all([
    studySessionPlanFixture({ goal, lessons: 2 }),
    libraryChapterFixture(),
    learningProfileFixture({ activeGoalId: goal.id, userId: user.id }),
  ]);

  const refs = lessons.map((lesson) => ({ chapterId: chapter.id, lessonId: lesson.id }));

  await Promise.all(
    lessons.flatMap((lesson, index) => [
      chapterLessonFixture({ chapterId: chapter.id, lessonId: lesson.id, position: index }),
      prisma.lesson.update({
        data: { contentStatus: "completed", summary: { ideas: [{ text: lesson.title }] } },
        where: { id: lesson.id },
      }),
      prisma.planItem.update({
        data: {
          chapterId: chapter.id,
          completedAt: new Date("2026-09-29T12:00:00Z"),
          status: "done",
        },
        where: { id: planItems[index]?.id },
      }),
    ]),
  );

  await layOutPlanFixture(plan.id);
  const review = await planItemFixture({ kind: "review", planId: plan.id, scheduledFor: EVE });
  mockSession(user.id);

  return { goal, refs, review, user };
}

async function today(goalId: string, maps = true) {
  const response = await readToday(request(`/today?goalId=${goalId}&timeZone=UTC`, { maps }));

  expect(response.status).toBe(200);

  return todayResponseSchema.parse(await response.json());
}

async function saveLesson(
  { goal, refs, user }: Awaited<ReturnType<typeof setupEve>>,
  index: number,
) {
  return prisma.savedMindMap.create({
    data: {
      goalId: goal.id,
      kind: "lesson",
      targetId: refs[index]?.lessonId ?? "",
      title: "Save",
      userId: user.id,
    },
  });
}

describe("exam eve mind map review", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
  });

  afterEach(() => vi.useRealTimers());

  it("previews suggestions read-only, then selects only readable saves", async () => {
    const fixture = await setupEve();
    const { goal, refs } = fixture;
    const preview = await countDatabaseStatements(() => today(goal.id));

    expect(preview.writes).toBe(0);

    expect(preview.result.session.blocks[0]).toMatchObject({
      estimatedMinutes: 2,
      kind: "review",
      maps: refs,
    });

    await saveLesson(fixture, 1);
    const saved = await today(goal.id);

    expect(saved.session.blocks[0]).toMatchObject({ estimatedMinutes: 1, maps: [refs[1]] });

    const legacy = await today(goal.id, false);

    expect(legacy.session.blocks.every((block) => block.maps === null)).toBe(true);
    expect(legacy.session.examTomorrow).toBe(true);
  });

  it("skips the previewed map review and gives its time back when put back", async () => {
    const { goal, refs } = await setupEve();
    const preview = await today(goal.id);
    const map = preview.session.blocks.find((block) => block.maps !== null)!;
    const path = `/goals/${goal.id}/study-sessions/block-skips`;
    const context = { params: Promise.resolve({ goalId: goal.id }) };

    expect(map).toMatchObject({ maps: refs, skip: "offer", skipRevision: null });

    const skipped = await setSkipped(
      request(path, {
        body: {
          shownDate: SHOWN_DATE,
          skipRevision: map.skipRevision,
          skipped: true,
          target: { kind: "ref", ref: toDayBlockRef(map) },
          timeZone: "UTC",
        },
      }),
      context,
    );

    expect(skipped.status).toBe(200);
    await expect(skipped.json()).resolves.toMatchObject({ status: "applied" });

    const day = await today(goal.id);
    assert(day.session.status !== "unstarted");

    const hidden = day.session.blocks.find((block) => block.maps !== null)!;

    expect(hidden).toMatchObject({ maps: refs, skip: "putBack", status: "skipped" });
    expect(day.session.nextPosition).not.toBe(hidden.position);

    expect(day.session.minutes.planned).toBe(
      preview.session.minutes.planned - map.estimatedMinutes,
    );

    const putBack = await setSkipped(
      request(path, {
        body: {
          shownDate: SHOWN_DATE,
          skipRevision: hidden.skipRevision,
          skipped: false,
          target: { blockId: hidden.id, kind: "block" },
          timeZone: "UTC",
        },
      }),
      context,
    );

    expect(putBack.status).toBe(200);
    await expect(putBack.json()).resolves.toMatchObject({ status: "applied" });

    const restored = await today(goal.id);

    expect(restored.session.blocks.find((block) => block.maps !== null)).toMatchObject({
      id: hidden.id,
      maps: refs,
      skip: "offer",
      status: "pending",
    });

    expect(restored.session.minutes.planned).toBe(preview.session.minutes.planned);
  });

  it("opens the planned review and freezes the latest deck once", async () => {
    const fixture = await setupEve();
    const { goal, refs } = fixture;
    await saveLesson(fixture, 0);

    const opened = await openDay(
      request(`/goals/${goal.id}/study-sessions`, {
        body: { shownDate: SHOWN_DATE, timeZone: "UTC" },
      }),
      { params: Promise.resolve({ goalId: goal.id }) },
    );

    expect(opened.status).toBe(201);

    const day = openedStudyDayResponseSchema.parse(await opened.json());
    const [block] = day.session.blocks;

    expect(block).toMatchObject({
      kind: "review",
      maps: [refs[0]],
      planItemKey: expect.any(String),
    });

    expect(day.session.missions.every((mission) => mission.kind !== "review")).toBe(true);

    const otherGoal = await goalFixture({ userId: fixture.user.id });
    await saveLesson({ ...fixture, goal: otherGoal }, 1);
    const blockId = block?.id ?? "";
    const sessionId = day.sessionId;

    const open = () =>
      start(
        request(`/study-sessions/${sessionId}/blocks/${blockId}/starts`, {
          body: { timeZone: "UTC" },
        }),
        { params: Promise.resolve({ blockId, sessionId }) },
      );

    const started = await open();

    expect(started.status).toBe(200);

    await prisma.savedMindMap.deleteMany({ where: { userId: fixture.user.id } });
    const replay = await open();

    expect(replay.status).toBe(200);

    await expect(
      prisma.studySessionBlock.findUniqueOrThrow({ where: { id: blockId } }),
    ).resolves.toMatchObject({ payload: { maps: refs }, status: "active" });

    await expect(
      prisma.followUp.count({ where: { kind: "prepareSession", userId: fixture.user.id } }),
    ).resolves.toBe(0);
  });

  it("drops the planned review once the exam moves off tomorrow", async () => {
    const { goal } = await setupEve();

    const opened = await openDay(
      request(`/goals/${goal.id}/study-sessions`, {
        body: { shownDate: SHOWN_DATE, timeZone: "UTC" },
      }),
      { params: Promise.resolve({ goalId: goal.id }) },
    );

    const day = openedStudyDayResponseSchema.parse(await opened.json());

    expect(day.session.blocks.some((block) => block.maps)).toBe(true);

    const moved = await editGoal(
      request(`/goals/${goal.id}`, { body: { targetDate: "2026-12-15" }, method: "PATCH" }),
      { params: Promise.resolve({ goalId: goal.id }) },
    );

    expect(moved.status).toBe(200);

    const reread = await today(goal.id);

    expect(reread.session.blocks.filter((block) => block.maps)).toStrictEqual([]);
  });

  it("brings the map review back when the date move is undone after a question review started", async () => {
    const { goal } = await setupEve();

    const opened = await openDay(
      request(`/goals/${goal.id}/study-sessions`, {
        body: { shownDate: SHOWN_DATE, timeZone: "UTC" },
      }),
      { params: Promise.resolve({ goalId: goal.id }) },
    );

    const day = openedStudyDayResponseSchema.parse(await opened.json());
    const maps = day.session.blocks.flatMap((block) => (block.maps ? [block.maps] : []));

    expect(maps).toHaveLength(1);

    const moved = await editGoal(
      request(`/goals/${goal.id}`, { body: { targetDate: "2026-12-15" }, method: "PATCH" }),
      { params: Promise.resolve({ goalId: goal.id }) },
    );

    const { change } = z.object({ change: z.object({ id: z.string() }) }).parse(await moved.json());

    const rebuilt = await today(goal.id);

    expect(rebuilt.session.blocks.filter((block) => block.maps)).toStrictEqual([]);

    const { id: sessionId } = await prisma.studySession.findFirstOrThrow({
      where: { goalId: goal.id, localDate: EVE },
    });

    await studySessionBlockFixture({
      kind: "review",
      payload: { skillIds: [] },
      sessionId,
      startedAt: NOW,
      status: "active",
    });

    const undone = await decideChange(
      request(`/goals/${goal.id}/plan/changes/${change.id}`, {
        body: { status: "undone", timeZone: "UTC" },
      }),
      { params: Promise.resolve({ changeId: change.id, goalId: goal.id }) },
    );

    expect(undone.status).toBe(200);

    const back = await today(goal.id);

    expect(back.session.blocks.flatMap((block) => (block.maps ? [block.maps] : []))).toStrictEqual(
      maps,
    );
  });

  it("offers and starts maps once after a finished mock", async () => {
    const { goal, refs, user } = await setupEve();

    const session = await studySessionFixture({
      endedAt: NOW,
      goalId: goal.id,
      localDate: EVE,
      startedAt: NOW,
      status: "completed",
      userId: user.id,
    });

    await studySessionBlockFixture({
      kind: "checkpoint",
      payload: {
        checkpoint: {
          kind: "weekly",
          mock: true,
          mockIdentity: { day: null, fullLength: false },
          passMark: 0,
          phase: null,
          timeLimitMinutes: 10,
        },
      },
      sessionId: session.id,
      status: "completed",
    });

    const preview = await today(goal.id);

    expect(preview.session.extraTime).toMatchObject({
      available: true,
      lessons: [],
      maps: 2,
      minutes: 2,
    });

    const legacy = await today(goal.id, false);

    expect(legacy.session.extraTime.maps).toBeNull();

    const append = () =>
      addExtra(
        request(`/study-sessions/${session.id}/extra-blocks`, { body: { timeZone: "UTC" } }),
        { params: Promise.resolve({ sessionId: session.id }) },
      );

    const [first, second] = await Promise.all([append(), append()]);
    const appended = [first, second].find((response) => response.ok);

    expect([first.ok, second.ok].filter(Boolean)).toHaveLength(1);

    expect(studyBlockSchema.parse(await appended?.json())).toMatchObject({
      extra: true,
      kind: "review",
      maps: refs,
      status: "active",
    });

    const alreadyAdded = await today(goal.id);

    expect(alreadyAdded.session.extraTime.maps).toBeNull();
  });

  it.each([
    { creditedSeconds: 42, elapsedSeconds: 42, maps: true },
    { creditedSeconds: 240, elapsedSeconds: 3600, maps: true },
    { creditedSeconds: 0, elapsedSeconds: 42, maps: false },
  ])(
    "credits $creditedSeconds seconds once after $elapsedSeconds seconds with map support $maps",
    async ({ creditedSeconds, elapsedSeconds, maps }) => {
      const { goal, refs, review, user } = await setupEve();
      const startedAt = new Date(NOW.getTime() - elapsedSeconds * MS_PER_SECOND);

      const session = await studySessionFixture({
        goalId: goal.id,
        localDate: EVE,
        startedAt,
        status: "active",
        userId: user.id,
      });

      const block = await studySessionBlockFixture({
        estimatedMinutes: 2,
        kind: "review",
        payload: {
          maps: refs,
          planItemId: review.id,
          timing: { activeAt: startedAt.toISOString(), elapsedMs: 0 },
        },
        sessionId: session.id,
        startedAt,
        status: "active",
      });

      const complete = () =>
        finish(
          request(`/study-sessions/${session.id}/blocks/${block.id}/completions`, {
            body: { timeZone: "UTC" },
            maps,
          }),
          { params: Promise.resolve({ blockId: block.id, sessionId: session.id }) },
        );

      const responses = await Promise.all([complete(), complete()]);

      expect(responses.some((response) => response.ok)).toBe(true);

      const replay = await complete();

      expect(replay.ok).toBe(true);

      await expect(
        prisma.studySessionBlock.findUniqueOrThrow({ where: { id: block.id } }),
      ).resolves.toMatchObject({ brainPower: 0, status: maps ? "completed" : "skipped" });

      await expect(
        prisma.studySession.findUniqueOrThrow({ where: { id: session.id } }),
      ).resolves.toMatchObject({ status: "completed" });

      await expect(
        prisma.planItem.findUniqueOrThrow({ where: { id: review.id } }),
      ).resolves.toMatchObject({ status: maps ? "done" : "todo" });

      await expect(
        prisma.learningEvent.findMany({ where: { lessonKind: "mapReview", userId: user.id } }),
      ).resolves.toMatchObject(maps ? [{ brainPower: 0, seconds: creditedSeconds }] : []);

      const progress = await prisma.dailyProgress.findUnique({
        where: { userDate: { date: EVE, userId: user.id } },
      });

      expect(progress?.timeSpentSeconds ?? 0).toBe(creditedSeconds);

      const owed = await prisma.followUp.findMany({ where: { userId: user.id } });

      expect(owed.map((followUp) => followUp.kind)).toStrictEqual(
        expect.arrayContaining(["checkDailyInsight", "prepareSession", "rememberSession"]),
      );
    },
  );
});
