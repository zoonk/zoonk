import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { layOutPlanFixture } from "@zoonk/testing/fixtures/goals";
import { learnerSkillFixture } from "@zoonk/testing/fixtures/learner";
import { libraryStepFixture } from "@zoonk/testing/fixtures/library-steps";
import { itemFixture, itemSetFixture, textSetContent } from "@zoonk/testing/fixtures/skills";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { signInLearner } from "../_test-utils/sign-in-learner";
import { learnerGoalFixture } from "../learner/_test-utils/learner-goal";
import { playBlock } from "../stops/_test-utils/play-stop";
import { SESSION_NOW, daysAgo, sessionGoalFixture } from "./_test-utils/session-goal";
import { addAreaPracticeBlock } from "./add-area-practice-block";
import { readBlockPayload } from "./block-payload";
import { getStudyBlock } from "./get-study-block";
import { QUESTION_CAP } from "./question-cap";

async function setup({ itemsPerSkill = 2 }: { itemsPerSkill?: number } = {}) {
  const user = await userFixture();
  const fixture = await learnerGoalFixture({ itemsPerSkill, rounds: [2, 2], userId: user.id });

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

  it("starts the practice in the goal's record of today, outside its block", async () => {
    const { chapters, goal, user } = await setup();

    const started = await addAreaPracticeBlock({
      goalId: goal.id,
      input: { areaId: chapters[1]?.id ?? "", timeZone: "UTC" },
    });

    if (started.status !== "ready") {
      throw new Error(`Expected a started practice, got ${started.status}`);
    }

    expect(started.block).toMatchObject({ kind: "practice", status: "active" });

    await expect(
      db.query.studySessions
        .findFirst({ where: { id: started.sessionId }, with: { blocks: true } })
        .then(foundRow),
    ).resolves.toMatchObject({
      blocks: [{ id: started.block.id, startedAt: SESSION_NOW, status: "active" }],
      goalId: goal.id,
      localDate: new Date("2026-09-30"),
      userId: user.id,
    });
  });

  it("requires a session, the learner's own goal and a known area", async () => {
    const { chapters, goal } = await setup();
    const input = { areaId: chapters[0]?.id ?? "", timeZone: "UTC" };

    mockSession(null);

    await expect(addAreaPracticeBlock({ goalId: goal.id, input })).resolves.toStrictEqual({
      status: "unauthorized",
    });

    await signInLearner();

    await expect(addAreaPracticeBlock({ goalId: goal.id, input })).resolves.toStrictEqual({
      status: "notFound",
    });
  });

  it("adds capped practice on only that area's skills, and a second tap opens the same block", async () => {
    const { chapters, goal, skills } = await setup({ itemsPerSkill: 8 });
    const input = { areaId: chapters[1]?.id ?? "", timeZone: "UTC" };

    const first = await addAreaPracticeBlock({ goalId: goal.id, input });

    expect(first).toMatchObject({
      block: { kind: "practice", status: "active", title: "Chapter 2" },
      status: "ready",
    });

    const blockId = first.status === "ready" ? first.block.id : "";
    const block = foundRow(await db.query.studySessionBlocks.findFirst({ where: { id: blockId } }));
    const { itemIds } = readBlockPayload(block);
    const items = await db.query.items.findMany({ where: { id: { in: [...itemIds] } } });
    const areaSkillIds = new Set([skills[2]?.id, skills[3]?.id]);

    expect(items).toHaveLength(QUESTION_CAP);
    expect(items.every((item) => areaSkillIds.has(item.skillId))).toBe(true);

    await expect(addAreaPracticeBlock({ goalId: goal.id, input })).resolves.toMatchObject({
      block: { id: blockId },
      status: "ready",
    });
  });

  it("keeps a skill taught again in the selected chapter", async () => {
    const { chapters, goal, planItems, skills } = await setup({ itemsPerSkill: 1 });

    await db
      .update(tables.planItems)
      .set({ skillId: skills[0]?.id })
      .where(matching.planItems({ id: { in: planItems.slice(2).map((item) => item.id) } }));

    await expect(
      addAreaPracticeBlock({
        goalId: goal.id,
        input: { areaId: chapters[1]?.id ?? "", timeZone: "UTC" },
      }),
    ).resolves.toMatchObject({
      block: { questions: 1, title: "Chapter 2", topics: ["Skill 1"] },
      status: "ready",
    });
  });

  it("asks and credits only the chosen chapter's questions from a shared passage", async () => {
    const { chapters, goal, skills, user } = await setup({ itemsPerSkill: 0 });
    const passage = textSetContent();
    const set = await itemSetFixture({ content: passage });

    const [outside, first, , second] = await Promise.all(
      [0, 3, 1, 2].map((index, setPosition) =>
        itemFixture({ setId: set.id, setPosition, skillId: skills[index]?.id ?? "" }),
      ),
    );

    const opened = await addAreaPracticeBlock({
      goalId: goal.id,
      input: { areaId: chapters[1]?.id ?? "", timeZone: "UTC" },
    });

    if (opened.status !== "ready") {
      throw new Error(`Expected chapter practice, got ${opened.status}`);
    }

    const ref = { blockId: opened.block.id, sessionId: opened.sessionId };

    const saved = foundRow(
      await db.query.studySessionBlocks.findFirst({ where: { id: ref.blockId } }),
    );

    expect(readBlockPayload(saved).itemIds).toStrictEqual([first?.id, second?.id]);
    expect(readBlockPayload(saved).skillIds).toStrictEqual([first?.skillId, second?.skillId]);

    expect(opened.block).toMatchObject({
      questions: 2,
      title: "Chapter 2",
      topics: ["Skill 4", "Skill 3"],
    });

    await expect(getStudyBlock(ref)).resolves.toMatchObject({
      detail: {
        questions: [first, second].map((item, position) => ({
          itemId: item?.id,
          set: { ...passage, count: 2, id: set.id, position },
        })),
      },
    });

    await playBlock({ ...ref, right: false });

    const attempts = await db.query.attempts.findMany({
      columns: { itemId: true, skillId: true },
      where: { studySessionId: ref.sessionId },
    });

    expect(attempts).toHaveLength(2);

    expect(new Set(attempts)).toStrictEqual(
      new Set([first, second].map((item) => ({ itemId: item?.id, skillId: item?.skillId }))),
    );

    await expect(
      db.query.mistakes
        .findFirst({ where: { itemId: foundRow(first).id, userId: user.id } })
        .then(foundRow),
    ).resolves.toMatchObject({
      skillId: first?.skillId,
      snapshot: { set: { ...passage, count: 2, position: 0 } },
    });

    await expect(
      db.query.learnerSkills
        .findFirst({ where: { skillId: foundRow(outside).skillId, userId: user.id } })
        .then(foundRow),
    ).resolves.toMatchObject({ reps: 2 });

    await expect(
      addAreaPracticeBlock({
        goalId: goal.id,
        input: { areaId: chapters[0]?.id ?? "", timeZone: "UTC" },
      }),
    ).resolves.toMatchObject({ block: { questions: 2, title: "Chapter 1" }, status: "ready" });
  });

  it("gives two taps at once on two areas each its own area's block", async () => {
    const { chapters, goal, skills } = await setup();
    const [firstArea = "", secondArea = ""] = chapters.map((chapter) => chapter.id);

    const [first, second] = await Promise.all(
      [firstArea, secondArea].map((areaId) =>
        addAreaPracticeBlock({ goalId: goal.id, input: { areaId, timeZone: "UTC" } }),
      ),
    );

    const blocks = await db.query.studySessionBlocks.findMany({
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

    const firstItems = await db.query.items.findMany({
      where: { id: { in: firstBlock ? readBlockPayload(firstBlock).itemIds : [] } },
    });

    expect(firstItems.every((item) => firstSkills.has(item.skillId))).toBe(true);
  });

  it("opens the area's next lesson when nothing there is studied yet", async () => {
    const user = await userFixture();
    const { goal, lessons, skills } = await sessionGoalFixture({ lessons: 2, userId: user.id });
    const first = lessons[0]?.id ?? "";

    await Promise.all([
      libraryStepFixture({ lessonId: first }),
      db
        .update(tables.lessons)
        .set({ contentStatus: "completed" })
        .where(eq(tables.lessons.id, first)),
    ]);

    mockSession(user.id);

    const result = await addAreaPracticeBlock({
      goalId: goal.id,
      input: { areaId: `skill:${skills[0]?.id}`, timeZone: "UTC" },
    });

    expect(result).toMatchObject({
      block: { kind: "learn", lessonId: lessons[0]?.id },
      status: "ready",
    });
  });

  it("says when an area has nothing left to practice or learn", async () => {
    const user = await userFixture();
    const { chapters, goal, plan } = await learnerGoalFixture({ rounds: [1], userId: user.id });

    await db
      .update(tables.planItems)
      .set({ status: "done" })
      .where(eq(tables.planItems.planId, plan.id));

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
