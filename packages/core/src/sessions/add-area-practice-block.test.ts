import { prisma } from "@zoonk/db";
import { layOutPlanFixture } from "@zoonk/testing/fixtures/goals";
import { learnerSkillFixture } from "@zoonk/testing/fixtures/learner";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { learnerGoalFixture } from "../learner/_test-utils/learner-goal";
import { getTodayStudySession } from "./_test-utils/open-today";
import { SESSION_NOW, daysAgo, sessionGoalFixture } from "./_test-utils/session-goal";
import { settleSessionDay } from "./_utils/settle-session-day";
import { addAreaPracticeBlock } from "./add-area-practice-block";
import { readBlockPayload } from "./block-payload";
import { getStudySession } from "./get-study-session";

async function setup({ itemsPerSkill = 2 }: { itemsPerSkill?: number } = {}) {
  const user = await userFixture();
  const fixture = await learnerGoalFixture({ itemsPerSkill, phases: [2, 2], userId: user.id });

  await Promise.all(
    fixture.skills.map((skill) =>
      learnerSkillFixture({
        difficulty: 5,
        lastReviewedAt: daysAgo(3),
        reps: 2,
        skillId: skill.id,
        stability: 2,
        state: "learning",
        userId: user.id,
      }),
    ),
  );

  await layOutPlanFixture(fixture.plan.id);
  mockSession(user.id);
  return { ...fixture, user };
}

describe(addAreaPracticeBlock, () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(SESSION_NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("keeps area practice outside the day count and first finish", async () => {
    const { chapters, goal, user } = await setup();
    const before = await getTodayStudySession({ goalId: goal.id });

    if (before.status !== "ready") {
      throw new Error("Expected a day");
    }

    const extra = await addAreaPracticeBlock({
      goalId: goal.id,
      input: { areaId: chapters[1]?.id ?? "", timeZone: "UTC" },
    });

    if (extra.status !== "ready") {
      throw new Error("Expected extra practice");
    }

    const after = await getStudySession({ input: {}, sessionId: extra.sessionId });

    expect(after).toMatchObject({ session: { sessionBar: before.session.sessionBar } });

    await prisma.studySessionBlock.updateMany({
      data: { completedAt: SESSION_NOW, status: "completed" },
      where: { id: { not: extra.block.id }, sessionId: extra.sessionId },
    });

    await prisma.studySession.update({
      data: {
        plannedMinutes: before.session.blocks.reduce(
          (sum, block) => sum + (block.estimatedMinutes ?? 0),
          0,
        ),
      },
      where: { id: extra.sessionId },
    });

    await settleSessionDay({ sessionId: extra.sessionId, timeZone: "UTC", userId: user.id });
    const stored = await prisma.studySession.findUniqueOrThrow({ where: { id: extra.sessionId } });

    expect(stored.endedAt).not.toBeNull();

    await expect(
      prisma.studySessionBlock.findUniqueOrThrow({ where: { id: extra.block.id } }),
    ).resolves.toMatchObject({ status: "pending" });
  });

  it("requires a session, the learner's own goal and a known area", async () => {
    const { chapters, goal } = await setup();
    const input = { areaId: chapters[0]?.id ?? "", timeZone: "UTC" };

    mockSession(null);

    await expect(addAreaPracticeBlock({ goalId: goal.id, input })).resolves.toStrictEqual({
      status: "unauthorized",
    });

    const other = await userFixture();
    mockSession(other.id);

    await expect(addAreaPracticeBlock({ goalId: goal.id, input })).resolves.toStrictEqual({
      status: "notFound",
    });
  });

  it("adds capped practice on only that area's skills, and a second tap opens the same block", async () => {
    const { chapters, goal, skills } = await setup();
    const input = { areaId: chapters[1]?.id ?? "", timeZone: "UTC" };

    const first = await addAreaPracticeBlock({ goalId: goal.id, input });

    expect(first).toMatchObject({
      block: { extra: true, kind: "practice", status: "pending", title: "Chapter 2" },
      status: "ready",
    });

    const blockId = first.status === "ready" ? first.block.id : "";
    const block = await prisma.studySessionBlock.findUniqueOrThrow({ where: { id: blockId } });
    const { itemIds } = readBlockPayload(block);
    const items = await prisma.item.findMany({ where: { id: { in: itemIds } } });
    const areaSkillIds = new Set([skills[2]?.id, skills[3]?.id]);

    expect(items.length).toBeGreaterThan(0);
    expect(items.every((item) => areaSkillIds.has(item.skillId))).toBe(true);

    await expect(addAreaPracticeBlock({ goalId: goal.id, input })).resolves.toMatchObject({
      block: { id: blockId },
      status: "ready",
    });
  });

  it("gives two taps at once on two areas each its own area's block", async () => {
    const { chapters, goal, skills } = await setup();
    const [firstArea = "", secondArea = ""] = chapters.map((chapter) => chapter.id);

    const [first, second] = await Promise.all(
      [firstArea, secondArea].map((areaId) =>
        addAreaPracticeBlock({ goalId: goal.id, input: { areaId, timeZone: "UTC" } }),
      ),
    );

    const blocks = await prisma.studySessionBlock.findMany({
      where: {
        id: {
          in: [first, second].flatMap((result) =>
            result?.status === "ready" ? [result.block.id] : [],
          ),
        },
      },
    });

    const areaOf = (blockId: string | undefined) =>
      blocks.find((block) => block.id === blockId) ?? null;

    const firstBlock = areaOf(first?.status === "ready" ? first.block.id : undefined);
    const secondBlock = areaOf(second?.status === "ready" ? second.block.id : undefined);

    expect(firstBlock && readBlockPayload(firstBlock).areaId).toBe(firstArea);
    expect(secondBlock && readBlockPayload(secondBlock).areaId).toBe(secondArea);
    expect(firstBlock?.id).not.toBe(secondBlock?.id);
    expect(firstBlock?.position).not.toBe(secondBlock?.position);

    const firstSkills = new Set([skills[0]?.id, skills[1]?.id]);

    const firstItems = await prisma.item.findMany({
      where: { id: { in: firstBlock ? readBlockPayload(firstBlock).itemIds : [] } },
    });

    expect(firstItems.every((item) => firstSkills.has(item.skillId))).toBe(true);
  });

  it("keeps adding bonus practice past two blocks a day", async () => {
    const { chapters, goal } = await setup({ itemsPerSkill: 10 });
    const [firstArea = "", secondArea = ""] = chapters.map((chapter) => chapter.id);

    const add = (areaId: string) =>
      addAreaPracticeBlock({ goalId: goal.id, input: { areaId, timeZone: "UTC" } });

    const finishAll = () =>
      prisma.studySessionBlock.updateMany({
        data: { status: "completed" },
        where: { session: { goalId: goal.id } },
      });

    await add(firstArea);
    await finishAll();
    await add(secondArea);
    await finishAll();

    await expect(add(firstArea)).resolves.toMatchObject({
      block: { extra: true, kind: "practice", status: "pending" },
      status: "ready",
    });

    const blocks = await prisma.studySessionBlock.findMany({
      where: { session: { goalId: goal.id } },
    });

    expect(blocks.filter((block) => readBlockPayload(block).extra)).toHaveLength(3);
  });

  it("opens the area's next lesson when nothing there is studied yet", async () => {
    const user = await userFixture();
    const { goal, lessons } = await sessionGoalFixture({ lessons: 2, userId: user.id });
    mockSession(user.id);

    const result = await addAreaPracticeBlock({
      goalId: goal.id,
      input: { areaId: "phase:0", timeZone: "UTC" },
    });

    expect(result).toMatchObject({
      block: { extra: true, kind: "learn", lessonId: lessons[0]?.id },
      status: "ready",
    });
  });

  it("says when an area has nothing left to practice or learn", async () => {
    const user = await userFixture();
    const { chapters, goal, plan } = await learnerGoalFixture({ phases: [1], userId: user.id });
    await prisma.planItem.updateMany({ data: { status: "done" }, where: { planId: plan.id } });
    mockSession(user.id);

    await expect(
      addAreaPracticeBlock({
        goalId: goal.id,
        input: { areaId: chapters[0]?.id ?? "", timeZone: "UTC" },
      }),
    ).resolves.toStrictEqual({ status: "nothingToPractice" });

    await expect(
      addAreaPracticeBlock({ goalId: goal.id, input: { areaId: "not-an-area", timeZone: "UTC" } }),
    ).resolves.toStrictEqual({ status: "notFound" });
  });
});
