import { type Goal, type TransactionClient, db, eq, foundRow, tables } from "@zoonk/db";
import "server-only";
import { findOwnedGoal } from "../../learner/_utils/owned-goal";
import { ensureGoalExamWords } from "../../library/exams/words/ensure-exam-words";
import {
  loadLearnerBlueprint,
  readLearnerExamContent,
} from "../../library/exams/words/learner-exam";
import { loadSubmittedName } from "../../library/exams/words/submitted-names";
import { withOnboardingMissions } from "../../onboarding-missions/with-onboarding-missions";
import { isPlanReady } from "../../plans/_utils/apply-plan-change";
import { markPlanWrite } from "../../plans/_utils/mark-plan-write";
import { applyChangeOperations } from "../../plans/_utils/part-areas";
import { type PlanContext } from "../../plans/_utils/plan-context";
import { writePlanMetadata } from "../../plans/_utils/plan-metadata-write";
import { loadPlanAtToken } from "../../plans/_utils/plan-token";
import { revalidatePlanTags } from "../../plans/_utils/replan";
import { applyPathEdit } from "../../plans/path/edit-path";
import { type PlanOperationError } from "../../plans/path/plan-operations";
import { withPlanRetry } from "../../plans/plan-conflict";
import { type PathChangeView } from "../../plans/plan-path-view-contract";
import { findChosenOptions } from "./choice-groups";
import { type ExamChoiceInput, REPLACES_EXAM_SUBJECT } from "./exam-choice-contract";
import { type ExamChoice, type ExamPicks, isSamePick } from "./exam-choices";
import { resolveExamSubjects } from "./exam-scope";

type ExamChoiceRefusal =
  | { error: PlanOperationError | "unknownOption"; status: "invalid" }
  | { status: "notFound" | "unauthorized" };

type ExamChoiceResult = ExamChoiceRefusal | { change: PathChangeView | null; status: "applied" };

const EXAM_CHOICE_NOTE = "The learner picked the options they take of one of the exam's choices.";

export async function findOfferedChoices({
  choices,
  goal,
  picks,
  db: client = db,
}: {
  choices: readonly ExamChoice[];
  goal: Pick<Goal, "examBlueprintId" | "language">;
  db?: TransactionClient;
  picks: ExamPicks;
}): Promise<ExamChoice[] | null> {
  const blueprint = goal.examBlueprintId
    ? await loadLearnerBlueprint(
        { examBlueprintId: goal.examBlueprintId, language: goal.language, wording: "store" },
        client,
      )
    : null;

  if (!blueprint) {
    return null;
  }

  const { structure } = readLearnerExamContent(blueprint);

  const { missing, named } = resolveExamSubjects({ examSubjects: picks.examSubjects, structure });

  const offeredIn = (choice: ExamChoice) => {
    if (missing.includes(choice.group)) {
      const [subject] = choice.subjects;

      return subject &&
        choice.subjects.length === 1 &&
        !named.has(subject) &&
        structure.subjects.some((item) => item.name === subject)
        ? { ...choice, [REPLACES_EXAM_SUBJECT]: true }
        : null;
    }

    const options = findChosenOptions({ choice, structure });
    return options && { group: choice.group, subjects: options.map(({ name }) => name) };
  };

  const picked = choices.map((choice) => offeredIn(choice));

  if (picked.every((choice) => choice !== null)) {
    return picked;
  }

  const word = await loadSubmittedName(
    { examBlueprintId: blueprint.id, language: goal.language },
    client,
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

  const applied = await applyChangeOperations({
    context,
    operations: changed.map((choice) => ({ kind: "setExamChoice", ...choice })),
  });

  if ("error" in applied) {
    return { error: applied.error, status: "invalid" };
  }

  await writePlanMetadata({
    context,
    write: async (tx) => {
      await markPlanWrite(tx, context.plan);

      foundRow(
        await tx
          .update(tables.plans)
          .set({ settings: applied.state.settings })
          .where(eq(tables.plans.id, context.plan.id))
          .returning({ id: tables.plans.id }),
      );
    },
  });

  revalidatePlanTags(goal.userId);
  return { change: null, status: "applied" };
}

type ChoiceRequest = { goalId: string; input: ExamChoiceInput };
type ChoicesWithContext = { choices: readonly ExamChoice[]; context: PlanContext };

async function applyPathChoices({
  choices,
  context,
}: ChoicesWithContext): Promise<ExamChoiceResult> {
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
): Promise<Result | ExamChoiceRefusal> {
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
      picks: context.state.settings,
    });

    if (!offered) {
      return { error: "unknownOption", status: "invalid" };
    }

    return save({ choices: offered, context });
  });
}

export function choosePathExamOption(request: ChoiceRequest) {
  return withOnboardingMissions({
    done: ["applied"],
    goalId: request.goalId,
    write: (): Promise<ExamChoiceResult> => withOfferedChoice(request, applyPathChoices),
  });
}
