import "server-only";
import { type AnalyticsEvent } from "../../analytics/events";
import { gradedTestAnswer, testEventContext, trackTestEvents } from "../../analytics/test-events";
import { ITEM_IMAGE_INCLUDE } from "../../library/items/item-image";
import { getAnswerTimeZone } from "../_utils/owned-goal";
import { unchanged, writeLearnerChange } from "../_utils/write-learner-change";
import { gradePlacementAnswer, parsePlacementItem } from "../placement/_utils/placement-items";
import { persistLearnerAnswer, publishLearnerAnswer } from "../record-learner-answer";
import { findOwnSitting, readOwnTestOut } from "./_utils/owned-test-out";
import { loadSittingAnswers, readQuestionRefs } from "./_utils/test-out-view";
import { type TestOutResult } from "./get-test-out";
import { type TestOutAnswerInput } from "./test-out-contract";
import { testOutEventName } from "./test-out-rules";

type AnswerEvents = Awaited<ReturnType<typeof persistLearnerAnswer>>["events"];

function answerKind({ chapterId, setId }: { chapterId: string | null; setId: string | null }) {
  if (setId) {
    return "listening";
  }

  return chapterId ? "course" : "reading";
}

/**
 * Saves one answer, to the sitting's next question; the same answer sent again changes nothing.
 * No verdict: the sitting says only how many are answered.
 */
export async function answerTestOut({
  goalId,
  input,
  testOutId,
}: {
  goalId: string;
  input: TestOutAnswerInput;
  testOutId: string;
}): Promise<TestOutResult | { status: "invalidItem" }> {
  const owned = await readOwnTestOut({ goalId, testOutId });

  if (owned.status !== "ready") {
    return owned;
  }

  const { goal, userId } = owned;
  const timeZone = getAnswerTimeZone({ goal, timeZone: input.timeZone });

  type Saved =
    | { status: "answered" | "finished" | "invalidItem" | "notFound" }
    | { event: AnalyticsEvent; events: AnswerEvents; status: "saved" };

  const saved = await writeLearnerChange<Saved>({ userId }, async (tx) => {
    const sitting = await findOwnSitting({ goalId, testOutId, tx, userId });

    if (!sitting || sitting.finishedAt) {
      return unchanged<Saved>({ status: sitting ? "finished" : "notFound" });
    }

    const refs = readQuestionRefs(sitting);
    const answers = await loadSittingAnswers({ testOutId, tx, userId });
    const answered = new Set(answers.map(({ itemId }) => itemId));

    if (answered.has(input.itemId)) {
      return unchanged<Saved>({ status: "answered" });
    }

    const next = refs.find(({ id }) => !answered.has(id));

    const row =
      next?.id === input.itemId
        ? await tx.item.findUnique({ include: ITEM_IMAGE_INCLUDE, where: { id: next.id } })
        : null;

    const item = row ? parsePlacementItem(row) : null;

    if (!item) {
      return unchanged<Saved>({ status: "invalidItem" });
    }

    const graded = gradePlacementAnswer({
      answer: input.answer,
      item,
      sortsOptions: next?.sortsOptions === true,
    });

    const recorded = await persistLearnerAnswer({
      input: {
        answer: graded.recorded,
        focusTestId: testOutId,
        graded: { durationMs: input.durationMs, isCorrect: graded.isCorrect },
        isPlacement: true,
        itemId: item.id,
        language: item.language,
        mistake: { questionText: graded.snapshot.question, snapshot: graded.snapshot },
        purpose: "diagnostic",
        skillId: item.skillId,
        targetLanguage: goal.targetLanguage,
        timeZone,
        userId,
      },
      transaction: tx,
    });

    const event: AnalyticsEvent = {
      name: "Test Answered",
      properties: {
        ...testEventContext(goal, {
          attemptId: testOutId,
          questions: refs.length,
          test: testOutEventName(sitting.chapterId),
        }),
        answer: gradedTestAnswer({
          correct: graded.isCorrect,
          unknown: "dontKnow" in input.answer,
        }),
        duration_ms: input.durationMs,
        kind: answerKind({ chapterId: sitting.chapterId, setId: row?.setId ?? null }),
        question_number: answers.length + 1,
        skill_id: item.skillId,
      },
    };

    return { event, events: recorded.events, status: "saved" };
  });

  if (saved.status === "notFound" || saved.status === "invalidItem") {
    return { status: saved.status };
  }

  if (saved.status === "saved") {
    publishLearnerAnswer({ events: saved.events, userId });
    trackTestEvents(goal, [saved.event]);
  }

  return owned.read();
}
