import { db, eq, foundRow, jsonAt, matching, tables } from "@zoonk/db";
import { languageGoalFixture } from "@zoonk/testing/fixtures/language";
import { libraryChapterFixture } from "@zoonk/testing/fixtures/library-chapters";
import { mediaAssetFixture } from "@zoonk/testing/fixtures/library-steps";
import { listeningSetFixture } from "@zoonk/testing/fixtures/listening";
import { choiceItemContent, itemFixture } from "@zoonk/testing/fixtures/skills";
import { usageRecordsFixture } from "@zoonk/testing/fixtures/usage";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { runDeferredWork } from "../../_test-utils/deferred-work";
import { mockSession } from "../../_test-utils/mock-session";
import { pickInPlacement } from "../../_test-utils/shown-choice";
import { signInLearner } from "../../_test-utils/sign-in-learner";
import { analytics } from "../../_test-utils/test-boundaries";
import { QUESTION_COST_MICROS, getDailySpendBudgetMicros } from "../../entitlements/limits";
import { loadPlanChangeView } from "../../plans/_utils/owned-plan";
import { getGoalPath } from "../../plans/get-goal-plan";
import { decidePathChange } from "../../plans/path/decide-path-change";
import { learnerGoalFixture } from "../_test-utils/learner-goal";
import { lowGuessTapItems, placementItemBank } from "../_test-utils/placement-tap-items";
import { openTestOut, takeTestOut } from "../_test-utils/test-out";
import { answerTestOut } from "./answer-test-out";
import { finishTestOut } from "./finish-test-out";
import { getTestOut } from "./get-test-out";
import { startTestOut } from "./start-test-out";

async function chapterGoal() {
  const user = await userFixture();
  const fixture = await learnerGoalFixture({ itemsPerSkill: 1, rounds: [4, 2], userId: user.id });
  mockSession(user.id);

  const taps = await Promise.all(fixture.skills.map((skill) => lowGuessTapItems(skill.id)));
  const right = new Map(taps.flat().map(({ answer, item }) => [item.id, answer]));

  const answer = (question: { itemId: string }) =>
    right.get(question.itemId) ?? pickInPlacement({ itemId: question.itemId });

  return { ...fixture, answer, chapterId: fixture.chapters[0]?.id ?? "", user };
}

describe("a chapter's test-out", () => {
  it("asks four questions per sampled topic, without the answers, and goes on with the same sitting", async () => {
    const { chapterId, goal, skills } = await chapterGoal();
    const scope = { chapterId };

    const testOut = await openTestOut({ goalId: goal.id, scope });

    expect(testOut.questions.map((question) => question.skillId)).toStrictEqual(
      Array.from({ length: 4 }, () => skills.slice(0, 4).map((skill) => skill.id)).flat(),
    );

    expect(testOut).toMatchObject({ answered: 0, chapterTitle: expect.any(String), total: 16 });
    expect(JSON.stringify(testOut)).not.toContain("isCorrect");

    await expect(startTestOut({ goalId: goal.id, scope })).resolves.toStrictEqual({
      status: "ready",
      testOutId: testOut.id,
    });
  });

  it("says what to write first, which the run writing it pays for, and nothing past the day's budget", async () => {
    const { chapterId, goal, skills, user } = await chapterGoal();
    const unwritten = skills[1]?.id ?? "";

    await db.delete(tables.items).where(eq(tables.items.skillId, unwritten));

    const start = () => startTestOut({ goalId: goal.id, scope: { chapterId } });
    const [started, retry] = await Promise.all([start(), start()]);

    expect(retry).toStrictEqual(started);

    expect(started).toMatchObject({
      analytics: { distinctId: user.id, goalId: goal.id },
      status: "write",
      write: { listening: false, questions: 4, skillIds: [unwritten] },
    });

    const testOutId = started.status === "write" ? started.testOutId : "";

    await expect(getTestOut({ goalId: goal.id, testOutId })).resolves.toMatchObject({
      testOut: { questions: [], total: 0 },
    });

    const spent = getDailySpendBudgetMicros("free") - 4 * QUESTION_COST_MICROS;
    await usageRecordsFixture({ costMicros: spent, count: 1, kind: "upload", userId: user.id });

    await expect(start()).resolves.toMatchObject({ status: "write" });

    await usageRecordsFixture({ costMicros: 1, count: 1, kind: "upload", userId: user.id });

    await expect(start()).resolves.toMatchObject({
      decision: { limit: { resource: "aiSpend" }, status: "limitReached" },
      status: "refused",
    });
  });

  it("tests only a chapter in the plan with lessons left to skip", async () => {
    const { chapterId, goal, planItems } = await chapterGoal();
    const elsewhere = await libraryChapterFixture();

    await expect(
      startTestOut({ goalId: goal.id, scope: { chapterId: elsewhere.id } }),
    ).resolves.toStrictEqual({ status: "notFound" });

    await db
      .update(tables.planItems)
      .set({ status: "done" })
      .where(matching.planItems({ id: { in: planItems.slice(0, 4).map((item) => item.id) } }));

    await expect(startTestOut({ goalId: goal.id, scope: { chapterId } })).resolves.toStrictEqual({
      status: "nothingToSkip",
    });
  });

  it("takes answers in order and each one once, and only from the learner who took it", async () => {
    const { answer, chapterId, goal } = await chapterGoal();
    const testOut = await openTestOut({ goalId: goal.id, scope: { chapterId } });
    const [first, second] = testOut.questions;

    if (!first || !second) {
      throw new Error("Expected questions");
    }

    const send = (question: typeof first) =>
      Promise.resolve(answer(question)).then((given) =>
        answerTestOut({
          goalId: goal.id,
          input: { answer: given, durationMs: 4000, itemId: question.itemId },
          testOutId: testOut.id,
        }),
      );

    await expect(send(second)).resolves.toStrictEqual({ status: "invalidItem" });
    await expect(send(first)).resolves.toMatchObject({ testOut: { answered: 1 } });
    await expect(send(first)).resolves.toMatchObject({ testOut: { answered: 1 } });

    await signInLearner();

    await expect(send(second)).resolves.toStrictEqual({ status: "notFound" });
  });

  it("waits for the learner's finish when they reopen after saving the last answer", async () => {
    const { answer, chapterId, goal } = await chapterGoal();
    const { id, questions } = await openTestOut({ goalId: goal.id, scope: { chapterId } });

    for (const question of questions) {
      // oxlint-disable-next-line no-await-in-loop -- A sitting saves answers in order.
      const given = await answer(question);

      // oxlint-disable-next-line no-await-in-loop -- A sitting saves answers in order.
      await answerTestOut({
        goalId: goal.id,
        input: { answer: given, durationMs: 4000, itemId: question.itemId },
        testOutId: id,
      });
    }

    await expect(getTestOut({ goalId: goal.id, testOutId: id })).resolves.toMatchObject({
      testOut: { answered: 16, result: null, total: 16 },
    });

    await expect(db.query.testOuts.findFirst({ where: { id } })).resolves.toMatchObject({
      finishedAt: null,
    });

    await expect(finishTestOut({ goalId: goal.id, testOutId: id })).resolves.toMatchObject({
      testOut: { celebration: expect.anything(), result: { correct: 16, passed: true, total: 16 } },
    });
  });

  it("skips each topic its answers confirm even when the test isn't passed, and counts the sitting once", async () => {
    const { answer, chapterId, goal, planItems, skills, user } = await chapterGoal();
    const [confirmed] = skills;
    const flush = runDeferredWork();

    const { finished, testOut } = await takeTestOut({
      answer: (question) =>
        question.skillId === confirmed?.id ? answer(question) : { dontKnow: true },
      answered: 13,
      goalId: goal.id,
      scope: { chapterId },
    });

    expect(finished).toMatchObject({
      status: "ready",
      testOut: {
        celebration: { reached: expect.any(Object) },
        result: { answered: 13, correct: 4, lessonsSkipped: 1, passed: false, total: 16 },
      },
    });

    const statuses = await db.query.planItems.findMany({
      orderBy: { position: "asc" },
      where: { id: { in: planItems.slice(0, 4).map((item) => item.id) } },
    });

    expect(statuses.map((item) => item.status)).toStrictEqual([
      "testedOut",
      "todo",
      "todo",
      "todo",
    ]);

    await expect(finishTestOut({ goalId: goal.id, testOutId: testOut.id })).resolves.toMatchObject({
      testOut: {
        celebration: null,
        result: { answered: 13, correct: 4, lessonsSkipped: 1, total: 16 },
      },
    });

    await expect(
      db.query.followUps.findFirst({
        where: { RAW: (row) => jsonAt(row.input, ["testOutId"]).eq(testOut.id), userId: user.id },
      }),
    ).resolves.toBeDefined();

    await expect(
      db.query.learningEvents.findMany({ where: { lessonKind: "testOut", userId: user.id } }),
    ).resolves.toMatchObject([
      {
        contentIds: {
          chapterId,
          testOutId: testOut.id,
          testOutPassed: "false",
          testOutStopped: "true",
        },
        seconds: 104,
      },
    ]);

    await expect(
      db.query.dailyProgress.findFirst({ where: { userId: user.id } }).then(foundRow),
    ).resolves.toMatchObject({ correctAnswers: 4, incorrectAnswers: 9, lessonsCompleted: 1 });

    await flush();

    const events = analytics.trackServerEvent.mock.calls.flat();

    expect(events.filter((event) => event.name === "Test Finished")).toMatchObject([
      {
        properties: { answered: 13, end: "stopped", lessons_skipped: 1, test: "chapter_test_out" },
      },
    ]);
  });

  it("skips the chapter on a pass, reports the chapter it finishes, and undoes while the plan stands", async () => {
    const { answer, chapterId, chapters, goal, planItems } = await chapterGoal();

    await db
      .update(tables.lessons)
      .set({ contentStatus: "completed" })
      .where(matching.lessons({ chapters: { chapterId } }));

    const { finished } = await takeTestOut({ answer, goalId: goal.id, scope: { chapterId } });

    expect(finished).toMatchObject({
      testOut: {
        celebration: { finishedChapter: { chapterId, goalId: goal.id, title: chapters[0]?.title } },
        result: {
          answered: 16,
          correct: 16,
          lessonsSkipped: 4,
          passed: true,
          total: 16,
          undone: false,
        },
      },
    });

    await expect(
      db.$count(
        tables.planItems,
        matching.planItems({
          kind: "lesson",
          planId: foundRow(planItems).planId,
          status: "testedOut",
        }),
      ),
    ).resolves.toBe(4);

    const changeId = finished.status === "ready" ? finished.testOut.result?.changeId : null;

    if (!changeId) {
      throw new Error("Expected the pass's Undo");
    }

    await expect(loadPlanChangeView(changeId)).resolves.toMatchObject({ canUndo: true });

    await expect(
      decidePathChange({ changeId, decision: { status: "undone" }, goalId: goal.id }),
    ).resolves.toMatchObject({ status: "updated" });

    const testOutId = finished.status === "ready" ? finished.testOut.id : "";

    await expect(getTestOut({ goalId: goal.id, testOutId })).resolves.toMatchObject({
      testOut: { result: { changeId: null, lessonsSkipped: 4, undone: true } },
    });
  });

  it("ends a sitting stopped before any answer without skipping or counting anything", async () => {
    const { chapterId, goal, user } = await chapterGoal();

    const { finished } = await takeTestOut({ answered: 0, goalId: goal.id, scope: { chapterId } });

    expect(finished).toMatchObject({
      testOut: {
        celebration: null,
        result: { answered: 0, lessonsSkipped: 0, passed: false, total: 16 },
      },
    });

    await expect(
      db.$count(tables.learningEvents, eq(tables.learningEvents.userId, user.id)),
    ).resolves.toBe(0);
  });

  it("takes off a big chapter only the topics it asked about", async () => {
    const user = await userFixture();

    const { chapters, goal, planItems, skills } = await learnerGoalFixture({
      itemsPerSkill: 0,
      rounds: [10, 1],
      userId: user.id,
    });

    const bank = await placementItemBank(skills.map((skill) => skill.id));
    const right = new Map(bank.flat().map(({ answer, item }) => [item.id, answer]));
    mockSession(user.id);

    const { finished, testOut } = await takeTestOut({
      answer: (question) =>
        right.get(question.itemId) ?? pickInPlacement({ itemId: question.itemId }),
      goalId: goal.id,
      scope: { chapterId: chapters[0]?.id ?? "" },
    });

    expect(testOut.total).toBe(32);
    expect(finished).toMatchObject({ testOut: { result: { passed: true } } });

    const stillToDo = await db.query.planItems.findMany({
      where: { id: { in: planItems.slice(0, 10).map((item) => item.id) }, status: "todo" },
    });

    expect(new Set(stillToDo.map((item) => item.skillId))).toStrictEqual(
      new Set([skills[4]?.id, skills[9]?.id]),
    );
  });
});

async function writeTapQuestions({ setId, skillId }: { setId?: string; skillId: string }) {
  const all = {
    ...choiceItemContent(),
    options: Array.from({ length: 5 }, (_, index) => ({
      isCorrect: index < 2,
      misconception: null,
      reason: "Explanation.",
      text: `Option ${index + 1}`,
    })),
    select: "all",
  };

  return Promise.all(
    [choiceItemContent(), all, all, all].map((content, setPosition) =>
      itemFixture({ content, setId, setPosition: setId ? setPosition : null, skillId }),
    ),
  );
}

async function levelGoal(level = "C1") {
  const fixture = await languageGoalFixture();
  const [reading, listening, untested] = fixture.skills;

  if (!reading || !listening || !untested) {
    throw new Error("Expected three topics");
  }

  const [goal] = await Promise.all([
    db
      .update(tables.goals)
      .set({ details: { level } })
      .where(eq(tables.goals.id, fixture.goal.id))
      .returning()
      .then(foundRow),
    db
      .update(tables.skills)
      .set({ cefrLevel: "C2" })
      .where(matching.skills({ id: { in: [reading.id, listening.id, untested.id] } })),
  ]);

  mockSession(fixture.user.id);
  return { ...fixture, goal, listening, reading };
}

const levelAnswer: NonNullable<Parameters<typeof takeTestOut>[0]["answer"]> = (question) => {
  const at = (text: string) => question.options?.indexOf(text) ?? -1;

  return "select" in question && question.select === "all"
    ? { selectedIndexes: ["Option 1", "Option 2"].map((text) => at(text)) }
    : { selectedIndex: at("Right answer") };
};

describe("a language level's test-out", () => {
  it("asks one reading and one listening topic, plays the recording, and skips only lessons teaching them", async () => {
    const { goal, items, listening, reading } = await levelGoal();
    const media = await mediaAssetFixture({ durationMs: 30_000, kind: "audio" });
    const set = await listeningSetFixture({ mediaAssetId: media.id });

    await Promise.all([
      writeTapQuestions({ skillId: reading.id }),
      writeTapQuestions({ setId: set.id, skillId: listening.id }),
    ]);

    const flush = runDeferredWork();

    const { finished, testOut } = await takeTestOut({
      answer: levelAnswer,
      goalId: goal.id,
      scope: { level: "C2" },
    });

    expect(testOut).toMatchObject({ level: "C2", targetLanguage: goal.targetLanguage, total: 8 });

    expect(
      testOut.questions.map((question) => Boolean(question.set?.listening?.audio)),
    ).toStrictEqual([false, false, false, false, true, true, true, true]);

    expect(finished).toMatchObject({
      testOut: { result: { correct: 8, lessonsSkipped: 2, passed: true, total: 8 } },
    });

    const statuses = await db.query.planItems.findMany({
      orderBy: { position: "asc" },
      where: { id: { in: items.slice(0, 3).map(({ id }) => id) } },
    });

    expect(statuses.map(({ status }) => status)).toStrictEqual(["testedOut", "testedOut", "todo"]);

    await flush();

    const events = analytics.trackServerEvent.mock.calls.flat();

    expect(events.filter((event) => event.name === "Test Started")).toMatchObject([
      { properties: { attempt_id: testOut.id, level: "C2", test: "level_test_out" } },
    ]);

    expect(events.filter((event) => event.name === "Test Answered")).toHaveLength(8);
  });

  it("requires reading and listening evidence even when both ask about the same topic", async () => {
    const { goal, reading } = await levelGoal();
    const media = await mediaAssetFixture({ durationMs: 30_000, kind: "audio" });
    const set = await listeningSetFixture({ mediaAssetId: media.id });

    await Promise.all([
      writeTapQuestions({ skillId: reading.id }),
      writeTapQuestions({ setId: set.id, skillId: reading.id }),
    ]);

    const { finished } = await takeTestOut({
      answer: levelAnswer,
      answered: 4,
      goalId: goal.id,
      scope: { level: "C2" },
    });

    expect(finished).toMatchObject({
      testOut: { result: { answered: 4, correct: 4, lessonsSkipped: 0, passed: false, total: 8 } },
    });
  });

  it("only starts a level that the learner is offered", async () => {
    const { goal, user } = await levelGoal("A2");

    await expect(startTestOut({ goalId: goal.id, scope: { level: "C2" } })).resolves.toStrictEqual({
      status: "nothingToSkip",
    });

    await db
      .update(tables.goals)
      .set({ details: { level: "C1", levelTest: { attempt: { attemptId: crypto.randomUUID() } } } })
      .where(eq(tables.goals.id, goal.id));

    await expect(startTestOut({ goalId: goal.id, scope: { level: "C2" } })).resolves.toStrictEqual({
      status: "nothingToSkip",
    });

    await expect(
      db.$count(tables.usageRecords, eq(tables.usageRecords.userId, user.id)),
    ).resolves.toBe(0);
  });

  it("writes the one reading topic and the recording a level asks about", async () => {
    const { goal } = await levelGoal();

    await expect(startTestOut({ goalId: goal.id, scope: { level: "C2" } })).resolves.toMatchObject({
      status: "write",
      write: { listening: true, questions: 8, skillIds: [expect.any(String)] },
    });
  });

  it("keeps offering a level its learner left open, even after today's misses", async () => {
    const { goal, listening, reading } = await levelGoal();
    const media = await mediaAssetFixture({ durationMs: 30_000, kind: "audio" });
    const set = await listeningSetFixture({ mediaAssetId: media.id });

    await Promise.all([
      db
        .update(tables.goals)
        .set({ details: { level: "C2" } })
        .where(eq(tables.goals.id, goal.id)),
      writeTapQuestions({ skillId: reading.id }),
      writeTapQuestions({ setId: set.id, skillId: listening.id }),
    ]);

    const testOut = await openTestOut({ goalId: goal.id, scope: { level: "C2" } });
    const [first] = testOut.questions;

    await answerTestOut({
      goalId: goal.id,
      input: { answer: { selectedIndex: 3 }, durationMs: 1500, itemId: first?.itemId ?? "" },
      testOutId: testOut.id,
    });

    await expect(getGoalPath(goal.id)).resolves.toMatchObject({
      plan: { placementTest: { nextTestOutLevel: "C2" } },
    });

    await expect(startTestOut({ goalId: goal.id, scope: { level: "C2" } })).resolves.toStrictEqual({
      status: "ready",
      testOutId: testOut.id,
    });
  });
});
