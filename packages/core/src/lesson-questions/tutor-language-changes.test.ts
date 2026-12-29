import { type PlanChangeRequest } from "@zoonk/ai/tasks/tutor/plan-change-requests";
import { db, foundRow } from "@zoonk/db";
import { describe, expect, it } from "vitest";
import { freezeClock } from "../_test-utils/frozen-clock";
import { loadPlanChangeView } from "../plans/_utils/owned-plan";
import { decidePathChange } from "../plans/path/decide-path-change";
import { refreshGoalPath } from "../plans/refresh-goal-path";
import { lessonQuestionItem } from "../sessions/_utils/lesson-question";
import { showChoiceInBlock } from "../sessions/_utils/session-items";
import { answerStudyQuestion } from "../sessions/answer-study-question";
import { readBlockPayload } from "../sessions/block-payload";
import { finishStudyBlock } from "../sessions/finish-study-block";
import { languageBlockFixture, nounLesson } from "../stops/_test-utils/language-block";
import { PATH_NOW, pathGoalFixture } from "../stops/_test-utils/path-goal";
import { readNext, skippedStop, startedStop } from "../stops/_test-utils/play-stop";
import { askBuddy, endBuddyAnswer } from "./_test-utils/ask-buddy";
import { planRequest } from "./_test-utils/plan-request";
import { parseLessonQuestionContextSnapshot } from "./_utils/context-snapshot-schema";
import { proposeTutorPlanChange } from "./propose-tutor-plan-change";

const CURRENT = "How shares work";
const AHEAD = "Picking dividend payers";

/** A learner two lessons into the first of two chapters, with the third lesson next. */
async function learner() {
  freezeClock(PATH_NOW);

  return languageBlockFixture({
    contents: [
      nounLesson(["rent", "aluguel"]),
      nounLesson(["desk", "armário"]),
      nounLesson(["lamp", "abajur"]),
    ],
    ends: ["done", "done"],
  });
}

type Request = Partial<PlanChangeRequest> & Pick<PlanChangeRequest, "kind">;

async function ask({ goalId, request }: { goalId: string; request: Request }) {
  const asked = await askBuddy({ goalId, question: "This is too hard for me." });
  const result = await proposeTutorPlanChange({ ...asked, requests: [planRequest(request)] });
  await endBuddyAnswer(asked);
  return result;
}

async function accept({ goalId, request }: { goalId: string; request: Request }) {
  const result = await ask({ goalId, request });

  if (result.status !== "proposed") {
    throw new Error(`Expected a proposal, received ${JSON.stringify(result)}`);
  }

  const { id: changeId } = result.change;
  const { quote } = await loadPlanChangeView(changeId);
  await decidePathChange({ changeId, decision: { quote, status: "applied" }, goalId });

  return {
    change: result.change,
    undo: () => decidePathChange({ changeId, decision: { status: "undone" }, goalId }),
  };
}

/** The title of the stop the learner starts now. */
async function nextTitle(goalId: string) {
  const { block, nextKey, review } = await readNext(goalId);
  const stop = [...block.stops, review].find((each) => each?.key === nextKey);
  return stop?.kind === "review" ? "review" : stop?.title;
}

describe("a language learner's requests to their buddy", () => {
  it("teaches the chapter they ask for next, by the title the buddy read", async () => {
    const { goal } = await learner();
    const asked = await askBuddy({ goalId: goal.id });
    await endBuddyAnswer(asked);

    const question = foundRow(
      await db.query.lessonQuestions.findFirst({ where: { id: asked.questionId } }),
    );

    expect(parseLessonQuestionContextSnapshot(question.contextSnapshot)).toMatchObject({
      chapters: { ahead: [CURRENT, AHEAD], easier: [], leftOut: [] },
    });

    await expect(nextTitle(goal.id)).resolves.toBe(`${CURRENT} 3`);

    const { undo } = await accept({
      goalId: goal.id,
      request: { chapters: [{ title: AHEAD, to: "next" }], kind: "moveChapters" },
    });

    await expect(nextTitle(goal.id)).resolves.toBe(`${AHEAD} 1`);

    await refreshGoalPath({ goalId: goal.id });

    await expect(nextTitle(goal.id)).resolves.toBe(`${AHEAD} 1`);

    await undo();

    await expect(nextTitle(goal.id)).resolves.toBe(`${CURRENT} 3`);
  });

  it("goes back over the chapter before anything new when lessons are too hard, once", async () => {
    const { goal } = await learner();
    const request = { kind: "addEasyRound" } as const;
    const { change } = await accept({ goalId: goal.id, request });

    expect(change.operations).toMatchObject([{ kind: "addEasyRound", title: CURRENT }]);

    const { nextKey, review } = await readNext(goal.id);

    expect(review).toMatchObject({ easier: true, key: nextKey, kind: "review", status: "todo" });

    const { opening } = await startedStop({ goalId: goal.id, stopKey: nextKey ?? "" });

    if (opening.kind !== "session" || !opening.blockId) {
      throw new Error("Expected the round to open");
    }

    const ids = { blockId: opening.blockId, sessionId: opening.sessionId };

    const block = foundRow(
      await db.query.studySessionBlocks.findFirst({ where: { id: ids.blockId } }),
    );

    const { lessonQuestions = [] } = readBlockPayload(block);

    expect(review?.questions).toBe(lessonQuestions.length);
    expect(lessonQuestions.length).toBeGreaterThanOrEqual(4);

    for (const question of lessonQuestions) {
      const shown = showChoiceInBlock({ blockId: ids.blockId, item: lessonQuestionItem(question) });

      const selectedIndex =
        shown.format === "multipleChoice"
          ? shown.content.options.findIndex((option) => option.isCorrect)
          : -1;

      // oxlint-disable-next-line no-await-in-loop -- One answer at a time, as a learner gives them.
      await answerStudyQuestion({
        ...ids,
        input: { answer: { selectedIndex }, durationMs: 4000, itemId: question.id },
      });
    }

    await expect(finishStudyBlock({ ...ids, input: {} })).resolves.toMatchObject({
      status: "ready",
    });

    await expect(nextTitle(goal.id)).resolves.toBe(`${CURRENT} 3`);
  });

  it("lets the learner pass over the round they asked for", async () => {
    const { goal } = await learner();

    const request = { kind: "addEasyRound" } as const;
    await accept({ goalId: goal.id, request });

    await expect(ask({ goalId: goal.id, request })).resolves.toMatchObject({
      entries: [{ result: "alreadySet" }],
      status: "notUnderstood",
    });

    const { nextKey } = await readNext(goal.id);

    await skippedStop({ goalId: goal.id, stopKey: nextKey ?? "" });

    await expect(nextTitle(goal.id)).resolves.toBe(`${CURRENT} 3`);
    await expect(ask({ goalId: goal.id, request })).resolves.toMatchObject({ status: "proposed" });
  });

  it("lets an open lesson wait behind what they ask for, and goes on with it after", async () => {
    const { goal } = await learner();
    const goalId = goal.id;
    const { nextKey: openKey } = await readNext(goalId);

    const opened = await startedStop({ goalId, stopKey: openKey ?? "" });

    const { change, undo } = await accept({
      goalId,
      request: { chapters: [{ title: AHEAD, to: "next" }], kind: "moveChapters" },
    });

    expect(change.effect).toMatchObject({
      chapters: { next: [AHEAD], out: [], waiting: [CURRENT] },
    });

    await expect(nextTitle(goalId)).resolves.toBe(`${AHEAD} 1`);

    await refreshGoalPath({ goalId });

    await expect(nextTitle(goalId)).resolves.toBe(`${AHEAD} 1`);

    const waiting = await startedStop({ goalId, stopKey: openKey ?? "" });

    expect(waiting.opening).toStrictEqual(opened.opening);

    await undo();

    await expect(readNext(goalId)).resolves.toMatchObject({ nextKey: openKey });

    await accept({ goalId, request: { kind: "addEasyRound" } });

    await expect(nextTitle(goalId)).resolves.toBe("review");

    const { nextKey: roundKey } = await readNext(goalId);

    await startedStop({ goalId, stopKey: roundKey ?? "" });
    await skippedStop({ goalId, stopKey: roundKey ?? "" });

    await expect(readNext(goalId)).resolves.toMatchObject({ nextKey: openKey });
  });

  it("answers a request that would change nothing without offering it", async () => {
    const { goal } = await learner();
    const goalId = goal.id;

    const results = [
      await ask({
        goalId,
        request: { chapters: [{ title: CURRENT, to: "next" }], kind: "moveChapters" },
      }),
      await ask({
        goalId,
        request: { chapters: [{ title: AHEAD, to: "later" }], kind: "moveChapters" },
      }),
      await ask({
        goalId,
        request: { chapters: [{ title: "Fishing", to: "next" }], kind: "moveChapters" },
      }),
      await ask({ goalId, request: { kind: "startLevelBelow" } }),
      await ask({ goalId, request: { bias: "easier", kind: "setDifficultyBias" } }),
    ];

    expect(
      results.map((result) => [
        result.status,
        "entries" in result && result.entries?.map((entry) => entry.result),
      ]),
    ).toStrictEqual([
      ["notUnderstood", ["alreadySet"]],
      ["unchanged", ["alreadySet"]],
      ["notUnderstood", ["unresolved"]],
      ["notUnderstood", ["alreadySet"]],
      ["notUnderstood", ["invalid"]],
    ]);

    await expect(
      db.query.planChanges.findMany({ where: { plan: { goalId } } }),
    ).resolves.toStrictEqual([]);
  });

  it("keeps these to language goals", async () => {
    freezeClock(PATH_NOW);
    const { goal } = await pathGoalFixture();

    await expect(
      ask({
        goalId: goal.id,
        request: { chapters: [{ title: AHEAD, to: "next" }], kind: "moveChapters" },
      }),
    ).resolves.toMatchObject({ entries: [{ result: "notLanguage" }] });
  });
});
