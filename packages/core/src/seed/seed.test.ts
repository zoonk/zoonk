import { prisma } from "@zoonk/db";
import { SEED_PERSONA_NAMES } from "@zoonk/db/prisma/seed/learners/seed-personas";
import { MS_PER_HOUR } from "@zoonk/utils/date";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { session as sessionBoundary } from "../_test-utils/test-boundaries";
import { listCurrentUserCompletedLessons } from "../completed-lessons/list-current-user-completed-lessons";
import { getPlayableLibraryLesson } from "../lesson-player/get-playable-library-lesson";
import { filterMistakesWithPracticeMaterial } from "../mistakes/mistake-practice-eligibility";
import { readMistakeSnapshot } from "../mistakes/mistake-snapshot";
import { getBlockElapsedMs } from "../sessions/_utils/block-timing";
import { seedPathPersonaCopy, seedPersonaCopy } from "./seed";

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
      const copy = await seedPersonaCopy({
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
        prisma.mistake.findMany({ where: { status: "open", userId: copy.userId } }),
        prisma.studySessionBlock.findMany({
          where: { session: { userId: copy.userId }, status: "active" },
        }),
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
  it.each(SEED_PERSONA_NAMES)("saves %s's lessons without dates", async (persona) => {
    const { goalId } = await seedPathPersonaCopy({
      copyKey: `path-copy-${persona}`,
      email: `path-copy-${persona}@zoonk.test`,
      persona,
    });

    const plan = await prisma.plan.findUniqueOrThrow({
      include: { items: true },
      where: { goalId },
    });

    expect(plan.inputsKey).toMatch(/^path:/u);
    expect(plan.items.every(({ scheduledFor }) => scheduledFor === null)).toBe(true);

    const lessons = plan.items.filter(({ kind }) => kind === "lesson");

    expect(lessons.length).toBeGreaterThan(0);

    expect(lessons.some(({ status }) => status === "done")).toBe(true);
  });

  it.each(SEED_PERSONA_NAMES)(
    "turns %s's history into finished sets, the set it's in and records by finish day",
    async (persona) => {
      const { goalId } = await seedPathPersonaCopy({
        copyKey: `path-sets-${persona}`,
        email: `path-sets-${persona}@zoonk.test`,
        persona,
      });

      const [sets, studied, blocks] = await Promise.all([
        prisma.goalSet.findMany({
          include: { stops: { orderBy: { position: "asc" } } },
          orderBy: { openedAt: "asc" },
          where: { goalId },
        }),
        prisma.planItem.count({
          where: { kind: "lesson", lessonId: { not: null }, plan: { goalId }, status: "done" },
        }),
        prisma.studySessionBlock.findMany({
          include: { session: { select: { localDate: true } }, stop: true },
          where: { session: { goalId } },
        }),
      ]);

      const stops = sets.flatMap((set) => set.stops);
      const past = sets.slice(0, -1);

      expect(sets.length).toBeGreaterThan(0);
      expect(past.every((set) => set.finishedAt !== null)).toBe(true);

      expect(
        sets.flatMap((set) => (set.finishedAt ? set.stops : [])).map((stop) => stop.status),
      ).not.toContain("todo");

      expect(stops.filter((stop) => stop.kind === "lesson" && stop.status === "done")).toHaveLength(
        studied,
      );

      expect(
        blocks.filter((block) => block.status === "completed" && block.kind === "learn"),
      ).toSatisfy((learned: typeof blocks) => learned.every((block) => block.stop !== null));

      expect(
        blocks.flatMap((block) =>
          block.status === "completed" ? [block.finishedOn?.getTime()] : [],
        ),
      ).toStrictEqual(
        blocks.flatMap((block) =>
          block.status === "completed" ? [block.session.localDate.getTime()] : [],
        ),
      );

      expect(blocks.map((block) => block.status)).not.toContain("pending");
    },
  );
});
