import { type Goal, type TransactionClient, prisma } from "@zoonk/db";
import { trackPlanEdited } from "../../analytics/track-plan-edited";
import "server-only";
import { oweGoalLessons } from "../../follow-ups/owe-goal-lessons";
import { findOwnedGoal } from "../../learner/_utils/owned-goal";
import { ensureGoalExamWords } from "../../library/exams/words/ensure-exam-words";
import {
  loadLearnerBlueprint,
  readLearnerExamContent,
} from "../../library/exams/words/learner-exam";
import { loadSubmittedName } from "../../library/exams/words/submitted-names";
import { applyChangeNow, isPlanReady } from "../../plans/_utils/apply-plan-change";
import { loadPlanChangeView } from "../../plans/_utils/owned-plan";
import { type PlanContext } from "../../plans/_utils/plan-context";
import { loadPlanAtToken } from "../../plans/_utils/plan-token";
import { hasSavedPath } from "../../plans/path/compute-path";
import { applyPathEdit } from "../../plans/path/edit-path";
import { withPlanRetry } from "../../plans/plan-conflict";
import { type PathChangeView } from "../../plans/plan-path-view-contract";
import { type PlanChangeView } from "../../plans/plan-view-contract";
import { type PlanOperationError } from "../../plans/planner/plan-operations";
import { findChosenOptions } from "./choice-groups";
import { type ExamChoiceInput } from "./exam-choice-contract";
import { type ExamChoice, isSamePick } from "./exam-choices";

export type ExamChoiceResult =
  | { change: PlanChangeView | null; status: "applied" }
  | { error: PlanOperationError | "unknownOption"; status: "invalid" }
  | { status: "notFound" | "unauthorized" };

const EXAM_CHOICE_NOTE = "The learner picked the options they take of one of the exam's choices.";

export async function findOfferedChoices({
  choices,
  goal,
  db = prisma,
}: {
  choices: readonly ExamChoice[];
  goal: Pick<Goal, "examBlueprintId" | "language">;
  db?: TransactionClient;
}): Promise<ExamChoice[] | null> {
  const blueprint = goal.examBlueprintId
    ? await loadLearnerBlueprint(
        { examBlueprintId: goal.examBlueprintId, language: goal.language, wording: "store" },
        db,
      )
    : null;

  if (!blueprint) {
    return null;
  }

  const { structure } = readLearnerExamContent(blueprint);

  const offeredIn = (choice: ExamChoice) => {
    const options = findChosenOptions({ choice, structure });
    return options && { group: choice.group, subjects: options.map(({ name }) => name) };
  };

  const picked = choices.map((choice) => offeredIn(choice));

  if (picked.every((choice) => choice !== null)) {
    return picked;
  }

  const word = await loadSubmittedName(
    { examBlueprintId: blueprint.id, language: goal.language },
    db,
  );

  const offered = choices.flatMap(
    (choice, index) =>
      picked[index] ??
      offeredIn({
        group: word(choice.group),
        subjects: choice.subjects.map((subject) => word(subject)),
      }) ??
      [],
  );

  return offered.length === choices.length ? offered : null;
}

async function applyChoices({
  choices,
  context,
}: {
  choices: readonly ExamChoice[];
  context: PlanContext;
}): Promise<ExamChoiceResult> {
  const current = context.state.settings.examChoices;

  const changed = choices.filter((choice) => !current.some((item) => isSamePick(item, choice)));

  if (changed.length === 0) {
    return { change: null, status: "applied" };
  }

  const { goal } = context;

  const result = await applyChangeNow({
    context,
    extraWrites: (tx) => oweGoalLessons({ db: tx, goalId: goal.id, userId: goal.userId }),
    followToday: true,
    operations: changed.map((choice) => ({ kind: "setExamChoice" as const, ...choice })),
    reason: EXAM_CHOICE_NOTE,
    source: "learner",
  });

  if (result.status === "invalid") {
    return result;
  }

  const change = result.status === "saved" ? null : await loadPlanChangeView(result.changeId);
  return { change, status: "applied" };
}

type PathExamChoiceResult =
  | Exclude<ExamChoiceResult, { status: "applied" }>
  | { change: PathChangeView | null; status: "applied" };

type ChoiceRequest = { goalId: string; input: ExamChoiceInput };
type ChoicesWithContext = { choices: readonly ExamChoice[]; context: PlanContext };

async function applyPathChoices({
  choices,
  context,
}: ChoicesWithContext): Promise<PathExamChoiceResult> {
  if (!isPlanReady(context)) {
    const saved = await applyChoices({ choices, context });
    return saved.status === "applied" ? { change: null, status: "applied" } : saved;
  }

  const outcome = await applyPathEdit({
    context,
    operations: choices.map((choice) => ({ kind: "setExamChoice", ...choice })),
    reason: EXAM_CHOICE_NOTE,
  });

  if (outcome.status === "invalid") {
    return {
      error: outcome.error === "retiredOperation" ? "unknownOption" : outcome.error,
      status: "invalid",
    };
  }

  if (outcome.status === "notFound") {
    return { status: "notFound" };
  }

  return { change: outcome.status === "applied" ? outcome.change : null, status: "applied" };
}

async function withOfferedChoice<Result>(
  { goalId, input }: ChoiceRequest,
  save: (data: ChoicesWithContext) => Promise<Result>,
): Promise<Result | Exclude<ExamChoiceResult, { status: "applied" }>> {
  const owned = await findOwnedGoal(goalId);

  if (owned.status !== "ready") {
    return owned;
  }

  await ensureGoalExamWords(owned.goal);

  return withPlanRetry(async () => {
    const context = await loadPlanAtToken(owned.goal.id, { timeZone: input.timeZone });

    if (!context) {
      return { status: "notFound" };
    }

    const offered = await findOfferedChoices({
      choices: [{ group: input.group, subjects: input.subjects }],
      goal: context.goal,
    });

    if (!offered) {
      return { error: "unknownOption", status: "invalid" };
    }

    return save({ choices: offered, context });
  });
}

export function choosePathExamOption(request: ChoiceRequest): Promise<PathExamChoiceResult> {
  return withOfferedChoice(request, applyPathChoices);
}

async function toExamChoiceResult(result: PathExamChoiceResult): Promise<ExamChoiceResult> {
  if (result.status !== "applied") {
    return result;
  }

  const change = result.change ? await loadPlanChangeView(result.change.id) : null;
  return { change, status: "applied" };
}

export async function chooseExamOption(request: ChoiceRequest): Promise<ExamChoiceResult> {
  return toExamChoiceResult(await choosePathExamOption(request));
}

export function chooseDatedExamOption(request: ChoiceRequest): Promise<ExamChoiceResult> {
  return withOfferedChoice(request, async (data): Promise<ExamChoiceResult> => {
    const { goal, plan } = data.context;

    if (hasSavedPath(plan.inputsKey)) {
      return toExamChoiceResult(await applyPathChoices(data));
    }

    const result = await applyChoices(data);

    if (result.status === "applied") {
      trackPlanEdited({ changeKind: "setExamChoice", goalId: goal.id, userId: goal.userId });
    }

    return result;
  });
}
