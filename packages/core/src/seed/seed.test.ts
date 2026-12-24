import { and, prisma } from "@zoonk/db";
import { SEED_PERSONA_NAMES } from "@zoonk/db/prisma/seed/learners/seed-personas";
import { MS_PER_HOUR } from "@zoonk/utils/date";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { session as sessionBoundary } from "../_test-utils/test-boundaries";
import { listCurrentUserCompletedLessons } from "../completed-lessons/list-current-user-completed-lessons";
import { getPlayableLibraryLesson } from "../lesson-player/get-playable-library-lesson";
import { filterMistakesWithPracticeMaterial } from "../mistakes/mistake-practice-eligibility";
import { readMistakeSnapshot } from "../mistakes/mistake-snapshot";
import { getBlockElapsedMs } from "../sessions/_utils/block-timing";
import { getGoalNext } from "../stops/get-goal-next";
import { seedPathPersonaCopy } from "./seed";

// Maya's day then has no review, so her second block is a lesson nobody has written yet.
const IN_MAYAS_STUDY_HOUR = new Date("2026-10-16T11:13:38Z");

describe("a persona's copy, opened later", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(IN_MAYAS_STUDY_HOUR);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it.each(SEED_PERSONA_NAMES)(
    "%s: finished lessons replay, open mistakes can be practiced, and the open block’s clock is stopped",
    async (persona) => {
      const copy = await seedPathPersonaCopy({
        copyKey: `later-${persona}`,
        email: `seed-later-${persona}@zoonk.test`,
        persona,
      });

      sessionBoundary.getSession.mockResolvedValue({ user: { id: copy.userId } });

      const completed = await listCurrentUserCompletedLessons({
        goalId: copy.goalId,
        limit: 50,
        offset: 0,
      });

      if (completed.status !== "ready") {
        throw new Error(`Could not list completed lessons for ${persona}`);
      }

      expect(completed.hasMore).toBe(false);
      expect(completed.lessons.length).toBeGreaterThan(0);

      const unavailable = await Promise.all(
        completed.lessons.map(async ({ lessonId, title }) => {
          const replay = await getPlayableLibraryLesson({ lessonId });
          return replay?.status === "ready" ? [] : [title];
        }),
      );

      expect(unavailable.flat()).toStrictEqual([]);

      const [mistakes, blocks] = await Promise.all([
        prisma.orm.public.Mistake.where({ status: "open", userId: copy.userId }).all(),
        prisma.orm.public.StudySessionBlock.where((row) =>
          and(
            row.session.some((sessionRow) => sessionRow.userId.eq(copy.userId)),
            row.status.eq("active"),
          ),
        ).all(),
      ]);

      const practiced = await filterMistakesWithPracticeMaterial({ mistakes });
      const practicedIds = new Set(practiced.map((mistake) => mistake.id));

      const stranded = mistakes
        .filter((mistake) => !practicedIds.has(mistake.id))
        .map((mistake) => readMistakeSnapshot(mistake.snapshot).question);

      const later = new Date(Date.now() + MS_PER_HOUR);
      const running = blocks.filter((block) => getBlockElapsedMs({ block, now: later }) > 0);

      expect({ running: running.length, stranded }).toStrictEqual({ running: 0, stranded: [] });
    },
  );
});

describe(seedPathPersonaCopy, () => {
  it.each(SEED_PERSONA_NAMES)("saves %s's lessons as a path", async (persona) => {
    const { goalId } = await seedPathPersonaCopy({
      copyKey: `path-copy-${persona}`,
      email: `path-copy-${persona}@zoonk.test`,
      persona,
    });

    const plan = await prisma.orm.public.Plan.where({ goalId }).include("items").firstOrThrow();

    expect(plan.inputsKey).toMatch(/^stages:/u);

    const lessons = plan.items.filter(({ kind }) => kind === "lesson");

    expect(lessons.length).toBeGreaterThan(0);

    expect(lessons.some(({ status }) => status === "done")).toBe(true);
  });

  it.each(SEED_PERSONA_NAMES)(
    "leaves %s inside the block its history reached, its records kept by finish day",
    async (persona) => {
      const { goalId, userId } = await seedPathPersonaCopy({
        copyKey: `path-day-${persona}`,
        email: `path-day-${persona}@zoonk.test`,
        persona,
      });

      sessionBoundary.getSession.mockResolvedValue({ user: { id: userId } });

      const [items, blocks, read] = await Promise.all([
        prisma.orm.public.PlanItem.where((row) => row.plan.some((plan) => plan.goalId.eq(goalId)))
          .orderBy((row) => row.position.asc())
          .all(),
        prisma.orm.public.StudySessionBlock.where((row) =>
          and(
            row.session.some((sessionRow) => sessionRow.goalId.eq(goalId)),
            row.status.eq("completed"),
          ),
        )
          .include("session", (sessionRow) => sessionRow.select("localDate"))
          .all(),
        getGoalNext({ goalId }),
      ]);

      const next = items.find((item) => item.status === "todo");
      const studied = new Set(items.flatMap((item) => (item.status === "done" ? item.id : [])));

      expect(read.status).toBe("ready");
      expect(studied.size).toBeGreaterThan(0);

      expect(
        items.filter((item) => item.position < (next?.position ?? 0) && item.status === "todo"),
      ).toStrictEqual([]);

      expect(blocks.map((block) => block.finishedOn?.getTime())).toStrictEqual(
        blocks.map((block) => block.session?.localDate.getTime()),
      );
    },
  );
});
