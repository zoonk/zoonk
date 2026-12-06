import { prisma } from "@zoonk/db";
import { planItemFixture } from "@zoonk/testing/fixtures/goals";
import { attemptFixture, learnerSkillFixture } from "@zoonk/testing/fixtures/learner";
import { learningEventFixture } from "@zoonk/testing/fixtures/learning-events";
import { lessonSkillFixture, libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import { studySessionFixture } from "@zoonk/testing/fixtures/study-sessions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { describe, expect, it, vi } from "vitest";
import { freezeClock } from "../_test-utils/frozen-clock";
import { mockSession } from "../_test-utils/mock-session";
import { pickInPlacement } from "../_test-utils/shown-choice";
import { learnerGoalFixture } from "../learner/_test-utils/learner-goal";
import { markSkillsKnown } from "../learner/_utils/known-skills";
import * as requestClock from "../learner/facts/request-instant";
import { answerPlacementQuestion } from "../learner/placement/answer-placement-question";
import { getRequestProgressDateContext } from "../progress/get-request-date-context";
import { measureSessionState } from "../sessions/_utils/capture-snapshot";
import { getGoalPreparation } from "./get-goal-preparation";

const NOW = new Date();
const daysAgo = (days: number) => new Date(NOW.getTime() - days * MS_PER_DAY);

function mockClock(now = NOW) {
  vi.spyOn(requestClock, "getRequestInstant").mockResolvedValue(now);

  vi.mocked(getRequestProgressDateContext).mockResolvedValue({
    currentDate: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())),
    currentInstant: now,
    timeZone: "UTC",
  });
}

async function setup() {
  const user = await userFixture();
  const fixture = await learnerGoalFixture({ itemsPerSkill: 3, phases: [2, 2], userId: user.id });
  mockSession(user.id);
  mockClock();

  return { ...fixture, user };
}

describe(getGoalPreparation, () => {
  it("keeps a high subject mean Growing until the globally heaviest skill is confirmed", async () => {
    const user = await userFixture();

    const { goal, items, plan, skills } = await learnerGoalFixture({
      itemsPerSkill: 2,
      phases: [20, 1],
      userId: user.id,
    });

    mockSession(user.id);
    mockClock();
    const at = daysAgo(10);
    const sitting = await studySessionFixture({ goalId: goal.id, userId: user.id });

    await prisma.plan.update({
      data: {
        graph: {
          phases: [{ name: "Base" }],
          skills: skills.map((entry, index) => ({
            area: index < 20 ? "Medium subjects" : "Hard subject",
            lessons: 1,
            name: entry.name,
            phase: 0,
            skillId: entry.id,
            weight: 1,
          })),
        },
      },
      where: { id: plan.id },
    });

    await prisma.goal.update({ data: { kind: "exam", timezone: "UTC" }, where: { id: goal.id } });

    await Promise.all([
      prisma.subscription.create({
        data: { plan: "plus", provider: "zoonk", referenceId: user.id, status: "active" },
      }),
      ...items.map((entry, index) =>
        prisma.item.update({ data: { difficulty: index < 40 ? 0 : 1 }, where: { id: entry.id } }),
      ),
      ...skills
        .slice(0, 20)
        .map((entry) =>
          learnerSkillFixture({
            difficulty: 5,
            lastReviewedAt: NOW,
            reps: 3,
            skillId: entry.id,
            stability: 100,
            state: "learning",
            userId: user.id,
          }),
        ),
      ...items
        .slice(0, 40)
        .map((entry) =>
          attemptFixture({
            answeredAt: at,
            itemId: entry.id,
            skillId: entry.skillId,
            studySessionId: sitting.id,
            userId: user.id,
          }),
        ),
      learningEventFixture({
        correctAnswers: 44,
        endedAt: at,
        goalId: goal.id,
        incorrectAnswers: 1,
        kind: "mock",
        userId: user.id,
      }),
    ]);

    const result = await getGoalPreparation(goal.id);

    if (result.status !== "ready") {
      throw new Error("Expected owned preparation");
    }

    const { preparation } = result;

    expect(preparation.components.coverage.heaviest.value).toBe(0);
    expect(preparation.value).toBeGreaterThan(0.85);

    expect(preparation.value).toBeCloseTo(
      preparation.sections.reduce((sum, entry) => sum + entry.preparation * entry.weight, 0),
    );

    expect(preparation.weekGain).toBe(0);

    const snapshot = await measureSessionState({
      goalId: goal.id,
      now: NOW,
      timeZone: "UTC",
      userId: user.id,
    });

    expect(snapshot.preparation).toBeCloseTo(preparation.value);
    expect(preparation.stage).toBe("growing");

    const hard = skills[20]!;
    const recent = new Date(NOW.getTime() - 1000);

    await Promise.all([
      attemptFixture({ answeredAt: recent, skillId: hard.id, userId: user.id }),
      learnerSkillFixture({
        difficulty: 5,
        lastReviewedAt: recent,
        reps: 3,
        skillId: hard.id,
        stability: 100,
        state: "learning",
        userId: user.id,
      }),
    ]);

    const confirmed = await getGoalPreparation(goal.id);

    if (confirmed.status !== "ready") {
      throw new Error("Expected confirmed owned preparation");
    }

    expect(confirmed.preparation.components.coverage.heaviest.value).toBe(1);
    expect(confirmed.preparation.stage).toBe("solid");

    expect(confirmed.preparation.weekGain).toBeCloseTo(
      confirmed.preparation.value - preparation.value,
      12,
    );
  });

  it("requires a signed-in learner and hides other learners' goals", async () => {
    const { goal } = await setup();

    mockSession(null);

    await expect(getGoalPreparation(goal.id)).resolves.toStrictEqual({ status: "unauthorized" });

    const other = await userFixture();
    mockSession(other.id);

    await expect(getGoalPreparation(goal.id)).resolves.toStrictEqual({ status: "notFound" });
  });

  it("starts at zero, with no estimated score before a mock", async () => {
    const { goal } = await setup();

    const result = await getGoalPreparation(goal.id);

    expect(result.status === "ready" && result.preparation).toMatchObject({
      estimatedScore: null,
      skills: { new: 4, total: 4 },
      stage: "starting",
      status: null,
      value: 0,
      weakestAreaId: null,
    });
  });

  it("measures the week's gain from Monday in the learner's time zone, so a Monday starts at zero", async () => {
    const { goal, skills, user } = await setup();
    const saturday = new Date("2026-10-03T15:00:00Z");
    // Monday 12:00 in São Paulo: the week began there at Monday 00:00 (03:00 UTC).
    const monday = new Date("2026-10-05T15:00:00Z");

    vi.mocked(getRequestProgressDateContext).mockResolvedValue({
      currentDate: new Date("2026-10-05T00:00:00Z"),
      currentInstant: monday,
      timeZone: "UTC",
    });

    const studied = (skillId: string, at: Date) =>
      Promise.all([
        learnerSkillFixture({
          createdAt: at,
          difficulty: 5,
          lastReviewedAt: at,
          recallDays: 1,
          reps: 2,
          skillId,
          stability: 10,
          state: "learning",
          userId: user.id,
        }),
        attemptFixture({ answeredAt: at, skillId, userId: user.id }),
      ]);

    await Promise.all([
      prisma.goal.update({ data: { timezone: "America/Sao_Paulo" }, where: { id: goal.id } }),
      studied(skills[0]?.id ?? "", saturday),
    ]);

    const lastWeekOnly = await getGoalPreparation(goal.id);

    expect(lastWeekOnly.status === "ready" && lastWeekOnly.preparation.value).toBeGreaterThan(0);
    expect(lastWeekOnly.status === "ready" && lastWeekOnly.preparation.weekGain).toBe(0);

    await studied(skills[1]?.id ?? "", new Date("2026-10-05T12:00:00Z"));

    const withMonday = await getGoalPreparation(goal.id);

    expect(withMonday.status === "ready" && withMonday.preparation.weekGain).toBeGreaterThan(0);
  });

  it("counts a bank item's first answer for mastery only when it was cold", async () => {
    const { goal, items, user } = await setup();
    const [seenInLesson, ...practiceItems] = items;
    const coldItems = practiceItems.slice(0, 6);

    if (!seenInLesson || coldItems.length !== 6) {
      throw new Error("Expected a lesson check and six practice items");
    }

    await Promise.all([
      attemptFixture({
        answeredAt: daysAgo(3),
        fromLesson: true,
        itemId: seenInLesson.id,
        skillId: seenInLesson.skillId,
        userId: user.id,
      }),
      attemptFixture({
        answeredAt: daysAgo(2),
        itemId: seenInLesson.id,
        skillId: seenInLesson.skillId,
        userId: user.id,
      }),
      ...coldItems.map((item) =>
        attemptFixture({
          answeredAt: daysAgo(1),
          itemId: item.id,
          skillId: item.skillId,
          userId: user.id,
        }),
      ),
    ]);

    await expect(getGoalPreparation(goal.id)).resolves.toMatchObject({
      preparation: { components: { mastery: { answered: 6, correct: 6 } } },
      status: "ready",
    });
  });

  it("measures studied skills, unseen questions and an exam's mocks by area", async () => {
    const { chapters, goal, items, skills, user } = await setup();
    const session = await studySessionFixture({ goalId: goal.id, userId: user.id });

    await Promise.all([
      prisma.goal.update({ data: { kind: "exam" }, where: { id: goal.id } }),
      prisma.subscription.create({
        data: { plan: "plus", provider: "zoonk", referenceId: user.id, status: "active" },
      }),
      learnerSkillFixture({
        createdAt: daysAgo(10),
        difficulty: 5,
        lastReviewedAt: daysAgo(1),
        recallDays: 1,
        reps: 3,
        skillId: skills[0]?.id ?? "",
        stability: 10,
        state: "solid",
        userId: user.id,
      }),
      learnerSkillFixture({
        createdAt: daysAgo(2),
        difficulty: 5,
        lastReviewedAt: daysAgo(2),
        reps: 1,
        skillId: skills[1]?.id ?? "",
        stability: 2,
        state: "learning",
        userId: user.id,
      }),
      attemptFixture({ answeredAt: daysAgo(2), skillId: skills[1]?.id ?? "", userId: user.id }),
      ...items
        .slice(0, 6)
        .map((item, index) =>
          attemptFixture({
            answeredAt: daysAgo(index + 1),
            isCorrect: index !== 5,
            itemId: item.id,
            skillId: item.skillId,
            studySessionId: session.id,
            userId: user.id,
          }),
        ),
      learningEventFixture({
        correctAnswers: 27,
        endedAt: daysAgo(3),
        goalId: goal.id,
        incorrectAnswers: 18,
        kind: "mock",
        userId: user.id,
      }),
      prisma.mockExam.create({
        data: {
          conditions: { purpose: "planned", shape: null },
          finishedAt: daysAgo(3),
          goalId: goal.id,
          result: { correct: 27, total: 45 },
          sectionStartedAt: daysAgo(3),
          status: "finished",
          userId: user.id,
        },
      }),
    ]);

    const result = await getGoalPreparation(goal.id);
    const preparation = result.status === "ready" ? result.preparation : null;

    expect(preparation?.components.coverage).toMatchObject({
      studiedSkills: 2,
      totalSkills: 4,
      value: 0.375,
    });

    expect(preparation?.components.mastery).toMatchObject({ answered: 6, correct: 5 });

    expect(preparation?.components.mocks).toStrictEqual({
      activity: "mockExam",
      kind: "mockExams",
      taken: 1,
      value: 0.6,
    });

    expect(preparation?.estimatedScore).toMatchObject({ mocks: 1, scale: "percent" });
    expect(preparation?.value).toBeGreaterThan(0);
    expect(preparation?.value).toBeLessThan(0.5);

    expect(
      preparation?.areas.map((area) => [area.areaId, area.title, area.skills.total]),
    ).toStrictEqual([
      [chapters[0]?.id, "Chapter 1", 2],
      [chapters[1]?.id, "Chapter 2", 2],
    ]);

    expect(preparation?.weakestAreaId).toBe(chapters[0]?.id);
  });

  it("counts hard skills more, and the session summary reads the same number", async () => {
    const { goal, items, skills, user } = await setup();
    const ids = skills.map((skill) => skill.id);
    const easy = new Set(ids.slice(0, 2));
    const practice = await studySessionFixture({ goalId: goal.id, userId: user.id });

    await Promise.all([
      prisma.item.updateMany({
        data: { difficulty: -1 },
        where: { skillId: { in: ids.slice(0, 2) } },
      }),
      prisma.item.updateMany({ data: { difficulty: 1 }, where: { skillId: { in: ids.slice(2) } } }),
    ]);

    await Promise.all(
      items
        .filter((item) => easy.has(item.skillId))
        .map((item, index) =>
          attemptFixture({
            answeredAt: daysAgo(index + 1),
            isCorrect: true,
            itemId: item.id,
            skillId: item.skillId,
            studySessionId: practice.id,
            userId: user.id,
          }),
        ),
    );

    const result = await getGoalPreparation(goal.id);
    const preparation = result.status === "ready" ? result.preparation : null;

    expect(preparation?.components.coverage).toStrictEqual({
      heaviest: { studiedSkills: 0, totalSkills: 2, value: 0 },
      studiedSkills: 2,
      totalSkills: 4,
      value: 0.25,
    });

    expect(preparation?.stage).not.toBe("solid");

    const session = await measureSessionState({
      goalId: goal.id,
      now: NOW,
      timeZone: "UTC",
      userId: user.id,
    });

    expect(session.preparation).toBe(preparation?.value);
  });

  it("counts what the learner showed, never what they only said they know", async () => {
    const { goal, skills, user } = await setup();
    const [first, second] = skills;

    await markSkillsKnown({
      knownAt: daysAgo(1),
      skillIds: [first?.id ?? "", second?.id ?? ""],
      timeZone: "UTC",
      userId: user.id,
    });

    const assumed = await getGoalPreparation(goal.id);
    const assumedPreparation = assumed.status === "ready" ? assumed.preparation : null;

    expect(assumedPreparation?.value).toBe(0);
    expect(assumedPreparation?.components.coverage).toMatchObject({ studiedSkills: 0 });
    expect(assumedPreparation?.components.retention.value).toBeNull();
    expect(assumedPreparation?.skills.fading).toBe(0);

    await attemptFixture({ answeredAt: NOW, skillId: first?.id ?? "", userId: user.id });

    const shown = await getGoalPreparation(goal.id);

    expect(shown.status === "ready" && shown.preparation.components.coverage).toMatchObject({
      studiedSkills: 1,
      totalSkills: 4,
    });

    expect(shown.status === "ready" && shown.preparation.value).toBeGreaterThan(0);
  });

  it("never counts 'I don't know yet', and a right placement answer only once practice confirms it", async () => {
    const { goal, items, skills, user } = await setup();
    const itemOf = (index: number) => items.find((item) => item.skillId === skills[index]?.id);

    await Promise.all(
      [0, 1, 2].map((index) =>
        answerPlacementQuestion({
          goalId: goal.id,
          input: { answer: { dontKnow: true }, durationMs: 4000, itemId: itemOf(index)?.id ?? "" },
        }),
      ),
    );

    // Answers are recorded at the real time, after the fixed clock's NOW.
    mockClock(new Date());

    const unknown = await getGoalPreparation(goal.id);
    const unknownPreparation = unknown.status === "ready" ? unknown.preparation : null;

    expect(unknownPreparation?.value).toBe(0);
    expect(unknownPreparation?.components.coverage).toMatchObject({ studiedSkills: 0 });

    await answerPlacementQuestion({
      goalId: goal.id,
      input: {
        answer: await pickInPlacement({ itemId: itemOf(3)?.id ?? "" }),
        durationMs: 4000,
        itemId: itemOf(3)?.id ?? "",
      },
    });

    mockClock(new Date());

    const claimed = await getGoalPreparation(goal.id);

    expect(claimed.status === "ready" && claimed.preparation.components.coverage).toMatchObject({
      studiedSkills: 0,
    });

    const session = await studySessionFixture({ goalId: goal.id, userId: user.id });
    const practiced = items.filter((item) => item.skillId === skills[3]?.id)[1];

    await attemptFixture({
      itemId: practiced?.id ?? null,
      skillId: skills[3]?.id ?? null,
      studySessionId: session.id,
      userId: user.id,
    });

    mockClock(new Date());

    const shown = await getGoalPreparation(goal.id);

    expect(shown.status === "ready" && shown.preparation.components.coverage).toMatchObject({
      studiedSkills: 1,
      totalSkills: 4,
    });
  });

  it("never counts a missed test answer, nor the test answer a skill left out of the plan rests on", async () => {
    const { goal, items, plan, skills, user } = await setup();
    const leftOut = await skillFixture({ name: "Left out for now" });
    const leftOutItem = await itemFixture({ skillId: leftOut.id });

    await prisma.plan.update({
      data: {
        graph: {
          phases: [{ name: "Phase 1" }, { name: "Phase 2" }],
          skills: [...skills, leftOut].map((skill, index) => ({
            lessons: 3,
            name: skill.name,
            phase: index < 2 ? 0 : 1,
            skillId: skill.id,
          })),
        },
      },
      where: { id: plan.id },
    });

    const missed = items.find((item) => item.skillId === skills[0]?.id);

    await Promise.all([
      pickInPlacement({ itemId: missed?.id ?? "", right: false }).then((answer) =>
        answerPlacementQuestion({
          goalId: goal.id,
          input: { answer, durationMs: 4000, itemId: missed?.id ?? "" },
        }),
      ),
      attemptFixture({ itemId: leftOutItem.id, skillId: leftOut.id, userId: user.id }),
    ]);

    mockClock(new Date());

    const placed = await getGoalPreparation(goal.id);

    expect(placed.status === "ready" && placed.preparation.components.coverage).toMatchObject({
      studiedSkills: 0,
      totalSkills: 5,
    });

    const session = await studySessionFixture({ goalId: goal.id, userId: user.id });

    await attemptFixture({
      itemId: leftOutItem.id,
      skillId: leftOut.id,
      studySessionId: session.id,
      userId: user.id,
    });

    mockClock(new Date());

    const reviewed = await getGoalPreparation(goal.id);

    expect(reviewed.status === "ready" && reviewed.preparation.components.coverage).toMatchObject({
      studiedSkills: 1,
      totalSkills: 5,
    });
  });

  it("counts a practice answer for its own plan skill only, not another whose lessons also teach it", async () => {
    const { goal, items, planItems, skills, user } = await setup();
    const [first, second] = skills;
    const lesson = await libraryLessonFixture();

    await Promise.all([
      lessonSkillFixture({ lessonId: lesson.id, skillId: first?.id ?? "" }),
      lessonSkillFixture({ lessonId: lesson.id, skillId: second?.id ?? "" }),
      prisma.planItem.update({
        data: { lessonId: lesson.id },
        where: { id: planItems[0]?.id ?? "" },
      }),
    ]);

    const session = await studySessionFixture({ goalId: goal.id, userId: user.id });

    await attemptFixture({
      answeredAt: NOW,
      itemId: items.find((item) => item.skillId === second?.id)?.id ?? null,
      skillId: second?.id ?? "",
      studySessionId: session.id,
      userId: user.id,
    });

    const result = await getGoalPreparation(goal.id);

    expect(result.status === "ready" && result.preparation.components.coverage).toMatchObject({
      studiedSkills: 1,
      totalSkills: 4,
    });
  });

  it("counts a lesson's answers for the plan skill the lesson teaches", async () => {
    const { goal, planItems, user } = await setup();
    const [lesson, lessonSkill] = await Promise.all([libraryLessonFixture(), skillFixture()]);

    await Promise.all([
      lessonSkillFixture({ lessonId: lesson.id, skillId: lessonSkill.id }),
      prisma.planItem.update({
        data: { lessonId: lesson.id, status: "done" },
        where: { id: planItems[0]?.id ?? "" },
      }),
    ]);

    await Promise.all([
      learnerSkillFixture({
        createdAt: NOW,
        difficulty: 5,
        lastReviewedAt: NOW,
        recallDays: 1,
        reps: 1,
        skillId: lessonSkill.id,
        stability: 3,
        state: "learning",
        userId: user.id,
      }),
      attemptFixture({ answeredAt: NOW, skillId: lessonSkill.id, userId: user.id }),
    ]);

    const result = await getGoalPreparation(goal.id);
    const preparation = result.status === "ready" ? result.preparation : null;

    expect(preparation?.components.coverage).toMatchObject({
      studiedSkills: 1,
      totalSkills: 4,
      value: 0.1875,
    });

    expect(preparation?.components.retention.value).toBeGreaterThan(0.9);
  });

  it("reads the plan skill's own memory once reviews keep it, not the finer skill its lesson trained once", async () => {
    const { goal, items, planItems, user } = await setup();
    const [lesson, lessonSkill] = await Promise.all([libraryLessonFixture(), skillFixture()]);
    const planSkillId = planItems[0]?.skillId ?? "";

    await Promise.all([
      lessonSkillFixture({ lessonId: lesson.id, skillId: lessonSkill.id }),
      prisma.planItem.update({
        data: { lessonId: lesson.id, status: "done" },
        where: { id: planItems[0]?.id ?? "" },
      }),
    ]);

    const session = await studySessionFixture({ goalId: goal.id, userId: user.id });

    await Promise.all([
      learnerSkillFixture({
        createdAt: daysAgo(60),
        difficulty: 5,
        lastReviewedAt: daysAgo(60),
        recallDays: 3,
        reps: 1,
        skillId: lessonSkill.id,
        stability: 3,
        state: "learning",
        userId: user.id,
      }),
      attemptFixture({ answeredAt: daysAgo(60), skillId: lessonSkill.id, userId: user.id }),
      learnerSkillFixture({
        createdAt: daysAgo(60),
        difficulty: 5,
        lastReviewedAt: daysAgo(1),
        recallDays: 60,
        reps: 4,
        skillId: planSkillId,
        stability: 60,
        state: "solid",
        userId: user.id,
      }),
      attemptFixture({
        answeredAt: daysAgo(1),
        itemId: items.find((item) => item.skillId === planSkillId)?.id ?? null,
        skillId: planSkillId,
        studySessionId: session.id,
        userId: user.id,
      }),
    ]);

    const result = await getGoalPreparation(goal.id);
    const preparation = result.status === "ready" ? result.preparation : null;

    expect(preparation?.components.coverage).toMatchObject({ studiedSkills: 1 });
    expect(preparation?.components.retention.value).toBeGreaterThan(0.9);
  });

  it("measures the whole goal, so the plan taking in a skill it had left out never lowers it", async () => {
    freezeClock();
    const { goal, plan, skills, user } = await setup();
    const leftOut = await skillFixture({ name: "Left out for now" });

    const answer = (skillId: string, at: Date) =>
      Promise.all([
        attemptFixture({ answeredAt: at, skillId, userId: user.id }),
        learnerSkillFixture({
          createdAt: at,
          difficulty: 5,
          lastReviewedAt: at,
          recallDays: 1,
          reps: 1,
          skillId,
          stability: 3,
          state: "learning",
          userId: user.id,
        }),
      ]);

    await prisma.plan.update({
      data: {
        graph: {
          phases: [{ name: "Phase 1" }, { name: "Phase 2" }],
          skills: [...skills, leftOut].map((skill, index) => ({
            lessons: 3,
            name: skill.name,
            phase: index < 2 ? 0 : 1,
            skillId: skill.id,
          })),
        },
      },
      where: { id: plan.id },
    });

    await answer(skills[0]?.id ?? "", daysAgo(1));

    const before = await getGoalPreparation(goal.id);

    expect(before.status === "ready" && before.preparation.components.coverage).toMatchObject({
      studiedSkills: 1,
      totalSkills: 5,
    });

    await planItemFixture({ phase: 1, planId: plan.id, position: 10, skillId: leftOut.id });

    const after = await getGoalPreparation(goal.id);

    expect(after.status === "ready" && after.preparation.value).toBe(
      before.status === "ready" ? before.preparation.value : null,
    );

    await answer(skills[1]?.id ?? "", NOW);

    const studied = await getGoalPreparation(goal.id);

    expect(studied.status === "ready" && studied.preparation.value).toBeGreaterThan(
      after.status === "ready" ? after.preparation.value : 1,
    );
  });

  it("uses Trickster fights and legacy quiz history to measure other goals", async () => {
    const { goal, user } = await setup();

    await Promise.all([
      learningEventFixture({
        correctAnswers: 4,
        endedAt: daysAgo(1),
        goalId: goal.id,
        incorrectAnswers: 1,
        kind: "checkpoint",
        lessonKind: "weeklyTrickster",
        userId: user.id,
      }),
      learningEventFixture({
        correctAnswers: 0,
        endedAt: daysAgo(1),
        goalId: goal.id,
        incorrectAnswers: 4,
        kind: "conversation",
        userId: user.id,
      }),
      learningEventFixture({
        correctAnswers: 8,
        endedAt: daysAgo(2),
        goalId: goal.id,
        incorrectAnswers: 2,
        kind: "checkpoint",
        lessonKind: "weeklyChallenge",
        userId: user.id,
      }),
      learningEventFixture({
        correctAnswers: 1,
        endedAt: daysAgo(1),
        goalId: goal.id,
        incorrectAnswers: 9,
        kind: "checkpoint",
        lessonKind: "boss",
        userId: user.id,
      }),
      learningEventFixture({
        correctAnswers: 0,
        endedAt: daysAgo(1),
        goalId: goal.id,
        incorrectAnswers: 10,
        kind: "mock",
        userId: user.id,
      }),
    ]);

    const result = await getGoalPreparation(goal.id);
    const preparation = result.status === "ready" ? result.preparation : null;

    expect(preparation?.components.mocks).toStrictEqual({
      activity: "trickster",
      kind: "weeklyChallenges",
      taken: 2,
      value: 0.8,
    });

    expect(preparation?.estimatedScore).toBeNull();
  });

  it("counts a full review in the exam's format as the test of a learner whose plan has no mocks", async () => {
    const { goal, user } = await setup();

    await prisma.goal.update({ data: { kind: "exam" }, where: { id: goal.id } });

    const before = await getGoalPreparation(goal.id);

    expect(before.status === "ready" && before.preparation.components.mocks).toStrictEqual({
      activity: "fullReview",
      kind: "fullReviews",
      taken: 0,
      value: null,
    });

    await Promise.all([
      learningEventFixture({
        correctAnswers: 16,
        endedAt: daysAgo(1),
        goalId: goal.id,
        incorrectAnswers: 4,
        kind: "questions",
        lessonKind: "fullReview",
        userId: user.id,
      }),
      learningEventFixture({
        correctAnswers: 5,
        endedAt: daysAgo(2),
        goalId: goal.id,
        incorrectAnswers: 5,
        kind: "questions",
        lessonKind: "practice",
        userId: user.id,
      }),
    ]);

    const result = await getGoalPreparation(goal.id);
    const preparation = result.status === "ready" ? result.preparation : null;

    expect(preparation?.components.mocks).toStrictEqual({
      activity: "fullReview",
      kind: "fullReviews",
      taken: 1,
      value: 0.8,
    });

    expect(preparation?.estimatedScore).toBeNull();
  });

  it("estimates a score only once the recent mocks hold enough of the exam, and never for part of it", async () => {
    const { goal, user } = await setup();

    await Promise.all([
      prisma.goal.update({ data: { kind: "exam" }, where: { id: goal.id } }),
      prisma.subscription.create({
        data: { plan: "plus", provider: "zoonk", referenceId: user.id, status: "active" },
      }),
    ]);

    async function finishMock({
      correct,
      days,
      shape,
      total,
    }: {
      correct: number;
      days: number;
      shape: { area: string | null; day: null; kind: "area" | "full" | "half" };
      total: number;
    }) {
      await Promise.all([
        prisma.mockExam.create({
          data: {
            conditions: { purpose: "practice", shape },
            createdAt: daysAgo(days),
            finishedAt: daysAgo(days),
            goalId: goal.id,
            result: { correct, total },
            sectionStartedAt: daysAgo(days),
            status: "finished",
            userId: user.id,
          },
        }),
        learningEventFixture({
          correctAnswers: correct,
          endedAt: daysAgo(days),
          goalId: goal.id,
          incorrectAnswers: total - correct,
          kind: "mock",
          userId: user.id,
        }),
      ]);
    }

    const estimate = async () => {
      const result = await getGoalPreparation(goal.id);
      return result.status === "ready" ? result.preparation.estimatedScore : undefined;
    };

    const ethics = { area: "Ética", day: null, kind: "area" } as const;

    await finishMock({ correct: 7, days: 6, shape: ethics, total: 8 });

    await expect(estimate()).resolves.toBeNull();

    await finishMock({ correct: 30, days: 4, shape: ethics, total: 40 });

    await expect(estimate()).resolves.toBeNull();

    await finishMock({
      correct: 30,
      days: 2,
      shape: { area: null, day: null, kind: "half" },
      total: 40,
    });

    const range = await estimate();

    expect(range).toMatchObject({ mocks: 3, scale: "percent" });
    expect(range?.high).toBeLessThan(100);

    await prisma.plan.update({
      data: { settings: { examSubjects: ["Ética"] } },
      where: { goalId: goal.id },
    });

    await expect(estimate()).resolves.toBeNull();
  });

  it("has no preparation for a quick explanation", async () => {
    const { goal } = await setup();
    await prisma.goal.update({ data: { kind: "explain" }, where: { id: goal.id } });

    await expect(getGoalPreparation(goal.id)).resolves.toStrictEqual({ status: "notFound" });
  });

  it("reports the plan status from scheduled items", async () => {
    const { goal, planItems } = await setup();
    const today = new Date(Date.UTC(NOW.getUTCFullYear(), NOW.getUTCMonth(), NOW.getUTCDate()));

    await Promise.all(
      planItems.map((item, index) =>
        prisma.planItem.update({
          data: {
            scheduledFor: new Date(today.getTime() + (index - 2) * MS_PER_DAY),
            status: index < 3 ? "done" : "todo",
          },
          where: { id: item.id },
        }),
      ),
    );

    const result = await getGoalPreparation(goal.id);

    expect(result.status === "ready" && result.preparation.status).toStrictEqual({
      kind: "onTrack",
    });
  });

  it("reports finished plans by completed work, and past their date with lessons left", async () => {
    const { goal, planItems } = await setup();
    const today = new Date(Date.UTC(NOW.getUTCFullYear(), NOW.getUTCMonth(), NOW.getUTCDate()));

    await Promise.all(
      planItems.map((item, index) =>
        prisma.planItem.update({
          data: {
            scheduledFor: new Date(today.getTime() + (index + 5) * MS_PER_DAY),
            status: "done",
          },
          where: { id: item.id },
        }),
      ),
    );

    const result = await getGoalPreparation(goal.id);

    expect(result.status === "ready" && result.preparation.status).toStrictEqual({
      kind: "finished",
    });

    await Promise.all([
      prisma.planItem.update({ data: { status: "skipped" }, where: { id: planItems[0]!.id } }),
      prisma.goal.update({
        data: { targetDate: new Date(today.getTime() - MS_PER_DAY) },
        where: { id: goal.id },
      }),
    ]);

    const past = await getGoalPreparation(goal.id);

    expect(past.status === "ready" && past.preparation.status).toStrictEqual({
      kind: "pastDate",
      lessons: 1,
    });
  });
});
