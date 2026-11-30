import { type LessonQuestionResource } from "@zoonk/core/lesson-questions/contract";
import { type PlanChangeView } from "@zoonk/core/plans/plan-view-contract";
import { type LessonQuestionApiError } from "./lesson-question-api";
import { type LessonQuestionContext } from "./lesson-question-context";
import { type LessonQuestionState } from "./lesson-question-state";
import { type LessonQuestionUsageRefusal, isUsageRefusal } from "./lesson-question-usage";

function sortQuestions(questions: LessonQuestionResource[]) {
  return questions.toSorted(
    (left, right) =>
      left.createdAt.localeCompare(right.createdAt) || left.id.localeCompare(right.id),
  );
}

export function updateQuestionById({
  questions,
  questionId,
  update,
}: {
  questions: LessonQuestionResource[];
  questionId: string;
  update: (question: LessonQuestionResource) => LessonQuestionResource;
}): LessonQuestionResource[] {
  return questions.map((question) => (question.id === questionId ? update(question) : question));
}

export function mergeCreatedQuestion({
  question,
  questions,
}: {
  question: LessonQuestionResource;
  questions: LessonQuestionResource[];
}) {
  const existingQuestion = questions.some((candidate) => candidate.id === question.id);

  if (!existingQuestion) {
    return sortQuestions([...questions, question]);
  }

  return updateQuestionById({
    questionId: question.id,
    questions,
    update: (current) => getLatestQuestion({ current, latest: question }),
  });
}

export function mergeEarlierQuestions({
  currentQuestions,
  earlierQuestions,
}: {
  currentQuestions: LessonQuestionResource[];
  earlierQuestions: LessonQuestionResource[];
}) {
  const currentQuestionIds = new Set(currentQuestions.map((question) => question.id));

  const newEarlierQuestions = earlierQuestions.filter(
    (question) => !currentQuestionIds.has(question.id),
  );

  return sortQuestions([...newEarlierQuestions, ...currentQuestions]);
}

export function mergeLatestQuestions({
  currentQuestions,
  latestQuestions,
}: {
  currentQuestions: LessonQuestionResource[];
  latestQuestions: LessonQuestionResource[];
}) {
  const currentQuestionById = new Map(currentQuestions.map((question) => [question.id, question]));
  const latestQuestionIds = new Set(latestQuestions.map((question) => question.id));

  const retainedEarlierQuestions = currentQuestions.filter(
    (question) => !latestQuestionIds.has(question.id),
  );

  return sortQuestions([
    ...retainedEarlierQuestions,
    ...latestQuestions.map((question) =>
      getLatestQuestion({ current: currentQuestionById.get(question.id), latest: question }),
    ),
  ]);
}

function getLatestQuestion({
  current,
  latest,
}: {
  current: LessonQuestionResource | undefined;
  latest: LessonQuestionResource;
}) {
  if (!current) {
    return latest;
  }

  if (
    (current.status === "completed" && latest.status !== "completed") ||
    current.updatedAt > latest.updatedAt
  ) {
    return current;
  }

  if (
    current.status === "running" &&
    latest.status === "running" &&
    current.answer &&
    !latest.answer
  ) {
    return { ...latest, answer: current.answer };
  }

  return latest;
}

export function endQuestionCreate({
  creating,
  draft,
}: Pick<LessonQuestionState, "creating" | "draft">) {
  return { creating: null, draft: draft || (creating?.draft ?? "") };
}

export function getQuestionRefusal({
  answerError,
  error,
  requestError,
}: Pick<
  LessonQuestionState,
  "answerError" | "error" | "requestError"
>): LessonQuestionUsageRefusal | null {
  if (error === "create" && isUsageRefusal(requestError)) {
    return requestError;
  }

  const answerRefusal = answerError?.reason;
  return isUsageRefusal(answerRefusal) ? answerRefusal : null;
}

/** Editing the draft clears a failed send's message, but a limit holds until it lifts. */
export function clearSendError(state: Pick<LessonQuestionState, "error" | "requestError">) {
  return isUsageRefusal(state.requestError)
    ? { error: state.error, requestError: state.requestError }
    : { error: null, requestError: null };
}

export function isSameDraftContext({
  current,
  next,
}: {
  current: LessonQuestionContext;
  next: LessonQuestionContext;
}) {
  if (current.kind !== next.kind) {
    return false;
  }

  if (current.kind === "answer" && next.kind === "answer") {
    return (
      current.step.id === next.step.id &&
      JSON.stringify(current.selectedAnswer) === JSON.stringify(next.selectedAnswer)
    );
  }

  if (current.kind === "step" && next.kind === "step") {
    return current.step.id === next.step.id;
  }

  if (current.kind === "item" && next.kind === "item") {
    return current.itemId === next.itemId;
  }

  if (current.kind === "lesson" && next.kind === "lesson") {
    return current.lessonId === next.lessonId;
  }

  return true;
}

export function getReconciledAnswerError({
  answerError,
  questions,
}: {
  answerError: { questionId: string; reason: LessonQuestionApiError } | null;
  questions: LessonQuestionResource[];
}) {
  if (!answerError) {
    return null;
  }

  const question = questions.find((candidate) => candidate.id === answerError.questionId);
  return question?.status === "failed" ? answerError : null;
}

export function replacePlanChanges({
  changeIds,
  questions,
}: {
  changeIds: string[];
  questions: LessonQuestionResource[];
}): LessonQuestionResource[] {
  const replaced = new Set(changeIds);

  return questions.map((question) =>
    question.planChange?.status === "proposed" && replaced.has(question.planChange.id)
      ? { ...question, planChange: { ...question.planChange, status: "replaced" } }
      : question,
  );
}

export function answerPlanChange({
  change,
  questions,
}: {
  change: PlanChangeView;
  questions: LessonQuestionResource[];
}): LessonQuestionResource[] {
  const movedPlan = change.status === "applied" || change.status === "undone";

  return questions.map((question) => {
    if (!question.planChange) {
      return question;
    }

    if (question.planChange.id === change.id) {
      return { ...question, planChange: change };
    }

    return movedPlan && question.planChange.canUndo
      ? { ...question, planChange: { ...question.planChange, canUndo: false } }
      : question;
  });
}
