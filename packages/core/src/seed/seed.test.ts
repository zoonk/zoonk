import { prisma } from "@zoonk/db";
import { SEED_PERSONA_NAMES } from "@zoonk/db/prisma/seed/learners/seed-personas";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_HOUR } from "@zoonk/utils/date";
import { after } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { linkGuestAccount } from "../../../auth/src/guests/link-guest-account";
import { guest } from "../../../db/src/prisma/seed/learners/personas/guest";
import { learnerGoalId } from "../../../db/src/prisma/seed/learners/write-goal";
import { writeLearner } from "../../../db/src/prisma/seed/learners/write-learner";
import { session as sessionBoundary } from "../_test-utils/test-boundaries";
import { getPassMark, hasPassedCheckpoint } from "../checkpoints/checkpoint-rules";
import { listCurrentUserCompletedLessons } from "../completed-lessons/list-current-user-completed-lessons";
import { getTargetLevel, loadLanguageSkillLevels } from "../language/levels/language-skill-levels";
import { getOwnLevel } from "../learner/placement/placement-contract";
import { getPlayableLibraryLesson } from "../lesson-player/get-playable-library-lesson";
import { filterMistakesWithPracticeMaterial } from "../mistakes/mistake-practice-eligibility";
import { readMistakeSnapshot } from "../mistakes/mistake-snapshot";
import { addDays, toIsoDate } from "../plans/planner/plan-calendar";
import { getBlockElapsedMs } from "../sessions/_utils/block-timing";
import { STUDY_SESSION_INCLUDE } from "../sessions/_utils/study-session-access";
import { readBlockPayload } from "../sessions/block-payload";
import { readMissionDocument } from "../sessions/missions/catalog";
import { getDayMissions } from "../sessions/missions/get-day-missions";
import { getOnboarding } from "../view-models/onboarding/get-onboarding";
import { seedPersonaCopy } from "./seed";

const FRIDAY = new Date("2026-10-16T20:52:12Z");
const TODAY = new Date("2026-10-16T00:00:00Z");
const HISTORY_DAYS = 14;

// Maya's day then has no review, so her second block is a lesson nobody has written yet.
const IN_MAYAS_STUDY_HOUR = new Date("2026-10-16T11:13:38Z");

const ANA_STUDY_DATES = Array.from({ length: HISTORY_DAYS }, (_, index) =>
  toIsoDate(addDays(TODAY, index - HISTORY_DAYS)),
);

async function listStudyDates(userId: string): Promise<string[]> {
  const days = await prisma.dailyProgress.findMany({
    orderBy: { date: "asc" },
    select: { date: true },
    where: { date: { lt: TODAY }, userId },
  });

  return days.map((day) => toIsoDate(day.date));
}

describe("seeded guest", () => {
  it("reseeds a guest after signup without taking back the account's goal or answers", async () => {
    const key = crypto.randomUUID();
    const learner = { ...guest, email: `seed-guest-${key}@zoonk.test`, key };
    const seed = () => writeLearner({ learner, now: FRIDAY, prisma });
    const first = await seed();
    const account = await userFixture();

    await linkGuestAccount({ account, guestUserId: first.userId });
    const second = await seed();

    expect(second.goalId).not.toBe(first.goalId);
    await expect(seed()).resolves.toMatchObject({ goalId: second.goalId, userId: second.userId });

    await expect(
      prisma.goal.findUniqueOrThrow({ where: { id: first.goalId } }),
    ).resolves.toMatchObject({ userId: account.id });

    await expect(
      prisma.userLearningProfile.findUniqueOrThrow({ where: { userId: account.id } }),
    ).resolves.toMatchObject({ activeGoalId: first.goalId });

    await expect(prisma.attempt.count({ where: { userId: account.id } })).resolves.toBe(
      guest.attempts.length,
    );
  });

  it("returns a goal taken by a previous failed reseed to the account that still has it active", async () => {
    const key = crypto.randomUUID();
    const learner = { ...guest, email: `seed-guest-${key}@zoonk.test`, key };

    const [anonymous, account] = await Promise.all([
      prisma.user.create({ data: { email: learner.email, isAnonymous: true, name: learner.name } }),
      userFixture(),
    ]);

    const previous = await goalFixture({
      id: learnerGoalId(learner, learner.goal),
      userId: anonymous.id,
    });

    await learningProfileFixture({ activeGoalId: previous.id, userId: account.id });
    const seeded = await writeLearner({ learner, now: FRIDAY, prisma });

    expect(seeded.goalId).not.toBe(previous.id);

    await expect(
      prisma.goal.findUniqueOrThrow({ where: { id: previous.id } }),
    ).resolves.toMatchObject({ userId: account.id });
  });
});

describe("a persona's copy", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(FRIDAY);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it.each([
    { reason: "I want to learn how to invest my first paycheck", wordsLanguage: undefined },
    { reason: "Quero aprender a investir meu primeiro salário", wordsLanguage: "pt" as const },
  ])(
    "uses the study locale for Pedro's own words unless overridden ($wordsLanguage)",
    async ({ reason, wordsLanguage }) => {
      const { goalId, userId } = await seedPersonaCopy({
        copyKey: crypto.randomUUID(),
        email: `pedro-en-${crypto.randomUUID()}@zoonk.test`,
        language: "en",
        persona: "stocks",
        wordsLanguage,
      });

      const [goal, memory] = await Promise.all([
        prisma.goal.findUniqueOrThrow({ where: { id: goalId } }),
        prisma.memoryFact.findFirstOrThrow({ where: { category: "goals", userId } }),
      ]);

      expect(goal).toMatchObject({
        details: { reason },
        language: "en",
        prompt: wordsLanguage
          ? "quero entender como funciona a bolsa de valores"
          : "I want to understand how the stock market works",
        title: "Understand the stock market",
      });

      expect(memory.statement).toBe(
        wordsLanguage
          ? "Quer aprender a investir o primeiro salário"
          : "Wants to learn how to invest his first paycheck",
      );
    },
  );

  it("reads Ana's exam facts and existing seven-day schedule through onboarding", async () => {
    vi.mocked(after).mockImplementation(() => {
      throw new Error("No request scope during seed");
    });

    const copy = await seedPersonaCopy({
      copyKey: "exam-facts",
      email: "seed-exam-facts@zoonk.test",
      persona: "exam",
    });

    await expect(
      prisma.followUp.findFirst({ where: { kind: "prepareMockSupply", userId: copy.userId } }),
    ).resolves.toMatchObject({ key: copy.goalId });

    const historicalAnswers = await prisma.mockExamAnswer.count({
      where: { mockExam: { goalId: copy.goalId, status: "finished" } },
    });

    expect(historicalAnswers).toBeGreaterThan(0);

    sessionBoundary.getSession.mockResolvedValue({ user: { id: copy.userId } });
    const result = await getOnboarding({ goalId: copy.goalId });

    expect(result.status).toBe("ready");

    if (result.status !== "ready") {
      throw new Error("Seeded onboarding unavailable");
    }

    expect(result.onboarding.goal.details).toMatchObject({
      examName: "ENEM",
      examTarget: "admission",
      institution: "UFMG",
      level: "intermediate",
      targetCourse: "Medicina",
      targetScore: "720",
    });

    expect(result.onboarding.goal.studyDays).toStrictEqual([0, 1, 2, 3, 4, 5, 6]);
  });

  it.each(["buddy", "hugeGoal"] as const)("reads %s's beginner level", async (persona) => {
    const copy = await seedPersonaCopy({
      copyKey: `level-${persona}`,
      email: `seed-level-${persona}@zoonk.test`,
      persona,
    });

    const goal = await prisma.goal.findUniqueOrThrow({ where: { id: copy.goalId } });

    expect(getOwnLevel({ goal })).toBe("none");

    expect(goal.details).toMatchObject({
      levelNote: persona === "buddy" ? "nada ainda" : "nothing yet",
    });
  });

  it("reads Marcos's tested skills and language target", async () => {
    const copy = await seedPersonaCopy({
      copyKey: "language-facts",
      email: "seed-language-facts@zoonk.test",
      persona: "language",
    });

    const goal = await prisma.goal.findUniqueOrThrow({ where: { id: copy.goalId } });
    const details = goal.details as Record<string, unknown>;

    expect(getTargetLevel(details)?.label).toBe("B1+");

    const levels = await loadLanguageSkillLevels({
      details,
      language: goal.targetLanguage!,
      userId: copy.userId,
    });

    expect(
      Object.fromEntries(levels.map((level) => [level.skill, level.startLabel])),
    ).toStrictEqual({ listening: "A2", reading: "B1", speaking: "A2", writing: "A2" });
  });

  it("retains the outcome of seeded past boss answers in blocks and missions", async () => {
    const copy = await seedPersonaCopy({
      copyKey: "past-wins",
      email: "past-wins@zoonk.test",
      persona: "buddy",
    });

    const sessions = await prisma.studySession.findMany({
      include: STUDY_SESSION_INCLUDE,
      where: { status: "completed", userId: copy.userId },
    });

    const challenges = sessions.flatMap((session) =>
      session.blocks.filter((block) => readBlockPayload(block).checkpoint?.kind === "boss"),
    );

    expect(challenges.length).toBeGreaterThan(0);

    await Promise.all(
      challenges.map(async (block) => {
        const attempts = await prisma.attempt.findMany({
          where: {
            itemId: { in: readBlockPayload(block).itemIds },
            studySessionId: block.sessionId,
          },
        });

        const passed = hasPassedCheckpoint({
          correct: attempts.filter((attempt) => attempt.isCorrect).length,
          passMark: getPassMark(attempts.length),
        });

        expect(readBlockPayload(block).milestoneReward?.bossWon).toBe(passed);
      }),
    );

    await Promise.all(
      sessions.map(async (session) => {
        const views = await getDayMissions({ session, timeZone: "America/Sao_Paulo" });

        for (const mission of views.filter((candidate) => candidate.kind === "challenge")) {
          expect(mission.status).toBe("done");
        }
      }),
    );
  });

  it.each(["535d0cba", "ef53361d"])(
    "has Ana's study days and her Friday under copy key %s",
    async (copyKey) => {
      const copy = await seedPersonaCopy({
        copyKey,
        email: `persona-copy-${copyKey}@zoonk.test`,
        persona: "exam",
      });

      const [dates, today] = await Promise.all([
        listStudyDates(copy.userId),
        prisma.studySession.findFirstOrThrow({
          select: { freshStart: true },
          where: { localDate: TODAY, userId: copy.userId },
        }),
      ]);

      expect({ dates, freshStart: today.freshStart }).toStrictEqual({
        dates: ANA_STUDY_DATES,
        freshStart: null,
      });

      const sessions = await prisma.studySession.findMany({
        include: STUDY_SESSION_INCLUDE,
        where: { localDate: { lt: TODAY }, userId: copy.userId },
      });

      const missions = sessions.map((session) => readMissionDocument(session.missions));

      expect(missions).toHaveLength(HISTORY_DAYS);
      expect(missions.every((document) => document !== null)).toBe(true);
      expect(missions.some((document) => (document?.picks.length ?? 0) > 0)).toBe(true);
    },
  );
});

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
