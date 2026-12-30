import { db, eq, foundRow, tables } from "@zoonk/db";
import { levelTestQuestions, storeLevelTestBankFixture } from "@zoonk/testing/fixtures/level-tests";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { CEFR_LEVELS } from "@zoonk/utils/cefr";
import { describe, expect, it } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { tapInLevelTest } from "../_test-utils/shown-choice";
import { uniqueLanguage } from "../_test-utils/unique-language";
import { answerLanguageLevelTest } from "../language/level-test/answer-language-level-test";
import { finishLanguageLevelTest } from "../language/level-test/finish-language-level-test";
import { startLanguageLevelTest } from "../language/level-test/start-language-level-test";
import { addSkillEvidence } from "../language/levels/record-language-evidence";
import { LEVEL_WINDOW_ANSWERS } from "../sessions/_utils/level-window";
import { planLibraryFixture, unplannedGoalFixture } from "./_test-utils/plan-library";
import { createGoalPath } from "./create-goal-plan";
import { refreshGoalPath } from "./refresh-goal-path";

async function takeTest(
  goalId: string,
  pair: { language: string; targetLanguage: string },
  path: "agree" | "lower" | "pass" | "practice" | "defer" | "deferLower",
) {
  const questions = levelTestQuestions(CEFR_LEVELS);

  const confirmations = questions.map(({ answerIndex, ...question }) => ({
    ...question,
    answerIndices: [answerIndex, 2],
    id: `check-${question.id}`,
    options: [...question.options, "e"],
  }));

  await storeLevelTestBankFixture({ content: { confirmations, questions }, pair });

  const started = await startLanguageLevelTest({ goalId });

  if (started.status !== "ready" || !started.test.attemptId) {
    throw new Error("Expected an attempt");
  }

  const { attemptId } = started.test;
  let view = started.test;

  while (
    view.status === "ready" &&
    (view.next.kind === "question" || view.next.kind === "confirmation")
  ) {
    const { kind, question } = view.next;

    const known = path !== "agree" || CEFR_LEVELS.indexOf(question.level) <= 1;
    const deferring = (path === "defer" || path === "deferLower") && question.skill === "listening";
    const unknown = path === "lower" || (path === "deferLower" && question.skill === "reading");

    const tap = (answerIndex: number) =>
      tapInLevelTest({
        answerIndex,
        attemptId,
        count: question.options.length,
        goalId,
        questionId: question.id,
      });

    // oxlint-disable-next-line no-await-in-loop -- Each response supplies the next question.
    const answer = await answerLanguageLevelTest({
      goalId,
      input: {
        answerIndex: kind === "confirmation" || unknown || deferring ? null : tap(Number(!known)),
        attemptId,
        questionId: question.id,
        ...(kind === "confirmation" && {
          answerIndices: (known ? [0, 2] : [1, 2]).map((index) => tap(index)),
        }),
        ...(deferring && { audioDeferred: true }),
      },
    });

    if (answer.status !== "ready") {
      throw new Error("Expected an accepted answer");
    }

    view = answer.test;
  }

  const result = await finishLanguageLevelTest(goalId, attemptId);

  return result.status === "ready" ? result.result?.end : result.status;
}

describe("the first lesson after language placement", () => {
  it.each([
    { expected: 1, expectedEnd: "nothing_to_check", path: "agree", stated: "basic" },
    { expected: 1, expectedEnd: null, path: "skip", stated: "B1+" },
    { expected: 1, expectedEnd: "audio_deferred", path: "defer", stated: "B1+" },
    { expected: 0, expectedEnd: "audio_deferred", path: "deferLower", stated: "intermediate" },
    { expected: 0, expectedEnd: null, path: "skip", stated: "basic" },
    { expected: 0, expectedEnd: "unknown_streak", path: "lower", stated: "B1+" },
    { expected: 3, expectedEnd: "check_passed", path: "pass", stated: "B1+" },
    { expected: 2, expectedEnd: "check_passed", path: "practice", stated: "B1+" },
    { expected: 1, expectedEnd: "unknown_streak", path: "raise", stated: "B1+" },
  ] as const)(
    "replans after $path for stated $stated",
    async ({ path, expected, expectedEnd, stated }) => {
      const user = await userFixture();
      const bands = ["beginner", "intermediate", "intermediate", "advanced"] as const;

      const library = await planLibraryFixture({
        skills: bands.map((level) => ({ lessons: 1, level })),
      });

      const pair = { language: uniqueLanguage(), targetLanguage: "ja" };

      const { goal, plan } = await unplannedGoalFixture({
        ...pair,
        details: { level: stated, targetScore: "C2" },
        kind: "language",
        userId: user.id,
      });

      await Promise.all(
        library.skills.map((skill, i) =>
          db
            .update(tables.skills)
            .set({ cefrLevel: (["A1", "B1", "B2", "C1"] as const)[i] })
            .where(eq(tables.skills.id, skill.id))
            .returning()
            .then(foundRow),
        ),
      );

      await createGoalPath({ goalId: goal.id, graph: library.graph });
      mockSession(user.id);

      const end =
        path === "skip" ? null : await takeTest(goal.id, pair, path === "raise" ? "lower" : path);

      expect(end).toBe(expectedEnd);

      const readFirstLesson = () =>
        db.query.planItems
          .findFirst({
            orderBy: { position: "asc" },
            where: { kind: "lesson", planId: plan.id, status: "todo" },
          })
          .then(foundRow);

      // The finish lays the plan out again itself; nothing else refreshes it first.
      const placedByFinish = await readFirstLesson();
      const placedFirst = library.skills[0]?.id;

      expect(path !== "deferLower" || placedByFinish.skillId === placedFirst).toBe(true);

      if (path === "practice") {
        await db.transaction((tx) =>
          addSkillEvidence(tx, {
            evidence: { ceiling: 4, correct: 0, total: LEVEL_WINDOW_ANSWERS },
            language: pair.targetLanguage,
            skill: "listening",
            startScore: 2,
            userId: user.id,
          }),
        );
      }

      if (path === "raise") {
        for (const skill of ["reading", "listening"] as const) {
          // Each window adds half a CEFR level. Two raise the measured A1 to A2, where B1 lessons start.
          for (let window = 0; window < 2; window += 1) {
            // oxlint-disable-next-line no-await-in-loop -- Each window works from the previous live score.
            await db.transaction((tx) =>
              addSkillEvidence(tx, {
                evidence: {
                  ceiling: 1.5,
                  correct: LEVEL_WINDOW_ANSWERS,
                  total: LEVEL_WINDOW_ANSWERS,
                },
                language: pair.targetLanguage,
                skill,
                startScore: 0,
                userId: user.id,
              }),
            );
          }
        }
      }

      await refreshGoalPath({ goalId: goal.id });

      const first = await readFirstLesson();

      expect(first.skillId).toBe(library.skills[expected]?.id);
    },
  );
});
