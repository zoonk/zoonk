import "server-only";
import { type Goal, type TransactionClient, db, foundRow, matching, tables } from "@zoonk/db";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { gradedTestAnswer, testEventContext, trackTestEvents } from "../../analytics/test-events";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getGoalsCacheTag } from "../../cache/tags";
import { libraryRowsVisibleTo } from "../../library/_utils/library-visibility";
import { getAskedItemFilter } from "../../library/items/item-field";
import { ITEM_IMAGE_INCLUDE } from "../../library/items/item-image";
import { loadQuestionBank } from "../../library/items/load-question-bank";
import { createLearnerAttempt } from "../_utils/create-learner-attempt";
import { findOwnedGoal, getAnswerTimeZone } from "../_utils/owned-goal";
import { unchanged, writeLearnerChange } from "../_utils/write-learner-change";
import {
  type LearnerAnswer,
  persistLearnerAnswer,
  publishLearnerAnswer,
} from "../record-learner-answer";
import { loadWritingSkillIds } from "../writing-skills";
import { isQuestionAsked } from "./_utils/is-question-asked";
import { type PlacementState, loadPlacementWithSummary } from "./_utils/load-placement-state";
import { SITTING_ANSWER_FILTER } from "./_utils/placement-answers";
import { matchesAttempt, readPlacementAttempt } from "./_utils/placement-attempt-record";
import {
  type PlacementItem,
  gradePlacementAnswer,
  parsePlacementItem,
} from "./_utils/placement-items";
import { saveTestSummary } from "./_utils/test-sitting";
import { type FocusTestRecord, readFocusTestRecord } from "./focus-test-state";
import { type PlacementAnswerInput, getOwnLevel } from "./placement-contract";

export type PlacementAnswerResult =
  | { isCorrect: boolean; placement: PlacementState; status: "ready" }
  | { status: "invalidItem" }
  | { status: "notFound" }
  | { status: "unauthorized" };

/** A question already asked stays answerable after re-planning removes its skill, provided it remains visible and exam-eligible. */
async function findGoalItem({
  goal,
  itemId,
}: {
  goal: Goal;
  itemId: string;
}): Promise<(PlacementItem & { difficulty: number | null }) | null> {
  const bank = await loadQuestionBank({ goal });

  const item = await db.query.items.findFirst({
    ...ITEM_IMAGE_INCLUDE,
    where: {
      id: itemId,
      skill: libraryRowsVisibleTo(goal.userId),
      ...getAskedItemFilter({ bank, examBlueprintId: goal.examBlueprintId }),
    },
  });

  const parsed = item ? parsePlacementItem(item) : null;
  return item && parsed ? { ...parsed, difficulty: item.difficulty } : null;
}

function answerEventContext({
  course,
  goal,
  sitting,
  sittingAnswers,
}: {
  course: PlacementState | null;
  goal: Goal;
  sitting: FocusTestRecord["sitting"] | undefined;
  sittingAnswers: number;
}) {
  if (course?.attempt) {
    const { id, part, questions } = course.attempt;

    return {
      ...testEventContext(goal, { attemptId: id, part, parts: 1, questions, test: "course" }),
      question_number: course.answered + 1,
    };
  }

  return sitting
    ? {
        ...testEventContext(goal, {
          attemptId: sitting.id,
          questions: sitting.questions,
          test: "focus",
        }),
        question_number: sittingAnswers + 1,
      }
    : null;
}

function countSittingAnswers(
  sitting: FocusTestRecord["sitting"] | undefined,
  userId: string,
  tx: TransactionClient,
) {
  return sitting
    ? tx.$count(
        tables.attempts,
        matching.attempts({ ...SITTING_ANSWER_FILTER, focusTestId: sitting.id, userId }),
      )
    : 0;
}

function readStoredAnswer({
  attemptId,
  itemId,
  userId,
  tx,
}: {
  attemptId: string | null;
  itemId: string;
  userId: string;
  tx: TransactionClient;
}) {
  return tx.query.attempts
    .findFirst({
      columns: { isCorrect: true },
      where: {
        ...SITTING_ANSWER_FILTER,
        ...(attemptId && { focusTestId: attemptId }),
        itemId,
        userId,
      },
    })
    .then((row) => row ?? null);
}

function answerTarget({
  goal,
  observed,
  request: { attemptId, part },
}: {
  goal: Goal;
  observed: Goal;
  request: PlacementAnswerInput;
}) {
  const { attempt, result } = readPlacementAttempt(goal);
  const sitting = readFocusTestRecord(goal)?.sitting;
  const finished = result !== null && result.attemptId === attemptId;

  if (goal.kind === "exam") {
    // A request without an ID can only answer the sitting open before and after taking the lock.
    const observedId = attemptId ?? readFocusTestRecord(observed)?.sitting?.id;

    if (!sitting || observedId !== sitting.id) {
      return null;
    }
  } else if (
    (goal.kind === "learn" && !attemptId) ||
    (!finished && !matchesAttempt({ attempt, attemptId, part }))
  ) {
    return null;
  }

  return { attempt, finished, sitting };
}

async function recordPlacementAnswer({
  goal: observed,
  input: request,
  item,
  timeZone,
}: {
  goal: Goal;
  input: PlacementAnswerInput;
  item: PlacementItem;
  timeZone: string;
}) {
  const { id: goalId, kind, userId } = observed;
  const { attemptId, itemId } = request;

  const saved = await writeLearnerChange({ planInputs: true, userId }, async (tx) => {
    const goal = foundRow(await tx.query.goals.findFirst({ where: { id: goalId } }));
    const target = answerTarget({ goal, observed, request });

    if (!target) {
      return unchanged(null);
    }

    const { attempt, finished, sitting } = target;
    const focusTestId = sitting?.id ?? null;

    const answered = await readStoredAnswer({
      attemptId: attemptId ?? focusTestId,
      itemId,
      tx,
      userId,
    });

    if (answered) {
      return unchanged({ analytics: null, events: null, isCorrect: answered.isCorrect });
    }

    if (finished) {
      return unchanged(null);
    }

    const sittingAnswers = await countSittingAnswers(sitting, userId, tx);

    if (sitting && sittingAnswers >= sitting.questions) {
      return unchanged(null);
    }

    const current =
      attempt || sitting ? await loadPlacementWithSummary({ goalId, tx, userId }) : null;

    if (current && !isQuestionAsked({ current, itemId })) {
      return unchanged(null);
    }

    const graded = gradePlacementAnswer({
      answer: request.answer,
      item,
      sortsOptions: (attempt ?? sitting)?.sortsOptions === true,
    });

    const { snapshot } = graded;

    const input: LearnerAnswer = {
      answer: request.answer,
      graded: { durationMs: request.durationMs, isCorrect: graded.isCorrect },
      isPlacement: true,
      itemId: item.id,
      language: item.language,
      mistake: { questionText: snapshot.question, snapshot },
      purpose: "diagnostic",
      skillId: item.skillId,
      timeZone,
      userId,
    };

    const analytics = answerEventContext({
      course: current?.state ?? null,
      goal,
      sitting,
      sittingAnswers,
    });

    if (attempt) {
      await createLearnerAttempt({
        answeredAt: new Date(),
        input: {
          ...input,
          answer: { ...input.answer, courseSearch: true },
          focusTestId: attempt.id,
        },
        transaction: tx,
      });

      return { analytics, events: [], isCorrect: input.graded.isCorrect };
    }

    const { events } = await persistLearnerAnswer({
      input: { ...input, focusTestId },
      transaction: tx,
    });

    return { analytics, events, isCorrect: input.graded.isCorrect };
  });

  if (saved?.events) {
    if (kind === "learn") {
      revalidateCacheTags([getGoalsCacheTag(userId)]);
    }

    publishLearnerAnswer({ events: saved.events, userId });
  }

  return saved
    ? { analytics: saved.analytics, isCorrect: saved.isCorrect, recorded: saved.events !== null }
    : null;
}

/** Records diagnostics without adding notebook mistakes; dontKnow is a valid answer. */
export async function answerPlacementQuestion({
  goalId,
  input,
}: {
  goalId: string;
  input: PlacementAnswerInput;
}): Promise<PlacementAnswerResult> {
  const owned = await findOwnedGoal(goalId);

  if (owned.status !== "ready") {
    return owned;
  }

  const previous = readPlacementAttempt(owned.goal).attempt;

  const [item, written] = await Promise.all([
    findGoalItem({ goal: owned.goal, itemId: input.itemId }),
    previous ? new Set<string>() : loadWritingSkillIds(goalId),
  ]);

  if (!item || written.has(item.skillId)) {
    return { status: "invalidItem" };
  }

  const timeZone = getAnswerTimeZone({ goal: owned.goal, timeZone: input.timeZone });
  const saved = await recordPlacementAnswer({ goal: owned.goal, input, item, timeZone });

  if (!saved) {
    return { status: "invalidItem" };
  }

  const { isCorrect, recorded } = saved;

  const read = {
    goalId,
    ownLevel: getOwnLevel({ goal: owned.goal, level: input.level }),
    timeZone,
    today: getDateInTimeZone({ date: new Date(), timeZone }),
    userId: owned.userId,
  };

  const { state: placement } =
    recorded && owned.goal.kind === "exam"
      ? await saveTestSummary(read)
      : await loadPlacementWithSummary(read);

  if (recorded) {
    const test = owned.goal.kind === "exam" ? "focus" : "course";

    const properties = saved.analytics ?? {
      ...testEventContext(owned.goal, { questions: null, test }),
      question_number: placement.answered,
    };

    trackTestEvents(owned.goal, [
      {
        name: "Test Answered",
        properties: {
          ...properties,
          answer: gradedTestAnswer({ correct: isCorrect, unknown: "dontKnow" in input.answer }),
          difficulty: item.difficulty,
          duration_ms: input.durationMs,
          kind: test,
          skill_id: item.skillId,
        },
      },
    ]);
  }

  return { isCorrect, placement, status: "ready" };
}
