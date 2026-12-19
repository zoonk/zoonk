import { type CurriculumScope } from "@zoonk/core/library/curriculum/curriculum-scope";
import { type GoalCurriculumInputs } from "@zoonk/core/library/curriculum/goal-curriculum-inputs";
import { isAwaitingGraphAnswers } from "@zoonk/core/library/curriculum/shared-graph-prompt";
import { type GoalKind } from "@zoonk/db";
import { sleep } from "workflow";
import { ANSWERS_POLL, MAX_ANSWERS_POLLS } from "../_shared/answers-wait";
import { isRunActiveStep } from "../_shared/is-run-active-step";
import { repeatUntil } from "../_shared/repeat-until";
import { beginGoalCurriculumStep, loadGoalCurriculumStep } from "./steps/goal-curriculum-steps";
import { goalProgressStep } from "./steps/goal-progress-step";

const RESEARCH_POLL = "3s";

const LEARN_RESEARCH_POLLS = 40;
const EXAM_RESEARCH_POLLS = 100;

/** Research reads a new exam's notice in a minute or two, and a learn goal's references within one. */
const MAX_RESEARCH_POLLS: Partial<Record<GoalKind, number>> = {
  exam: EXAM_RESEARCH_POLLS,
  learn: LEARN_RESEARCH_POLLS,
};

const MAX_COUNTRY_POLLS = 60;

const LATE_RESEARCH_POLL = "30s";
const MAX_LATE_RESEARCH_POLLS = 60;

function waitForResearch({
  isActive,
  poll = RESEARCH_POLL,
  times,
}: {
  isActive: () => Promise<boolean>;
  poll?: typeof LATE_RESEARCH_POLL | typeof RESEARCH_POLL;
  times: number;
}): Promise<boolean> {
  return repeatUntil({ done: (active) => !active, run: isActive, times, wait: () => sleep(poll) });
}

/**
 * For work the learner doesn't wait on, such as reconciling a plan with an exam's notice or
 * rebuilding it, so slow research is checked on longer.
 */
export async function waitOutResearch(isActive: () => Promise<boolean>): Promise<void> {
  const active = await waitForResearch({ isActive, times: EXAM_RESEARCH_POLLS });

  if (active) {
    await waitForResearch({ isActive, poll: LATE_RESEARCH_POLL, times: MAX_LATE_RESEARCH_POLLS });
  }
}

async function waitForAnswers({
  goalId,
  scope,
}: {
  goalId: string;
  scope: CurriculumScope;
}): Promise<GoalCurriculumInputs | null> {
  await repeatUntil({
    done: (inputs) => !inputs || !isAwaitingGraphAnswers({ inputs, scope }),
    run: () => loadGoalCurriculumStep(goalId),
    times: MAX_ANSWERS_POLLS,
    wait: () => sleep(ANSWERS_POLL),
  });

  return beginGoalCurriculumStep({ goalId, scope });
}

export async function waitForContentCountry(
  initial: GoalCurriculumInputs,
): Promise<GoalCurriculumInputs | null> {
  if (!initial.unansweredQuestions.includes("contentCountry")) {
    return initial;
  }

  const waited = await repeatUntil({
    done: (inputs) => !inputs || !inputs.unansweredQuestions.includes("contentCountry"),
    run: () => loadGoalCurriculumStep(initial.goal.id),
    times: MAX_COUNTRY_POLLS,
    wait: () => sleep(ANSWERS_POLL),
  });

  if (!waited?.unansweredQuestions.includes("contentCountry")) {
    return waited;
  }

  const inputs = await beginGoalCurriculumStep({
    goalId: initial.goal.id,
    scope: { ownerId: null },
  });

  if (inputs?.unansweredQuestions.includes("contentCountry")) {
    throw new Error("Choose the content country before preparing these lessons.");
  }

  return inputs;
}

export function isBuiltBeforeResearch({
  inputs,
  researchId,
}: {
  inputs: GoalCurriculumInputs;
  researchId?: string | null;
}): boolean {
  return Boolean(researchId) && inputs.goal.kind === "exam" && !inputs.hasMaterial;
}

export async function loadResearchedInputs({
  inputs,
  late = false,
  researchId,
}: {
  inputs: GoalCurriculumInputs;
  late?: boolean;
  researchId: string;
}): Promise<GoalCurriculumInputs | null> {
  const isActive = () => isRunActiveStep(researchId);
  const times = MAX_RESEARCH_POLLS[inputs.goal.kind];

  if (late) {
    await waitOutResearch(isActive);
  } else if (times) {
    await waitForResearch({ isActive, times });
  }

  return loadGoalCurriculumStep(inputs.goal.id);
}

async function waitForReading({
  inputs,
  researchId,
}: {
  inputs: GoalCurriculumInputs;
  researchId: string;
}): Promise<GoalCurriculumInputs | null> {
  const entityId = inputs.goal.id;
  const isExam = inputs.goal.kind === "exam";

  if (isExam) {
    await goalProgressStep({ entityId, status: "started", step: "readExamNotice" });
  }

  const researched = await loadResearchedInputs({ inputs, researchId });

  if (isExam) {
    await goalProgressStep({ entityId, status: "completed", step: "readExamNotice" });
  }

  return researched;
}

/**
 * Research records whether the goal is about a product right after deciding it, so the graph can
 * title the product's course; a run that ends without recording it ends the wait too.
 */
async function waitForProductDecision({
  inputs,
  researchId,
}: {
  inputs: GoalCurriculumInputs;
  researchId: string;
}): Promise<GoalCurriculumInputs | null> {
  const { loaded } = await repeatUntil({
    done: (latest) => latest.decided,
    run: async () => {
      const active = await isRunActiveStep(researchId);
      const latest = await loadGoalCurriculumStep(inputs.goal.id);
      return { decided: !active || !latest || latest.productChecked, loaded: latest };
    },
    times: LEARN_RESEARCH_POLLS,
    wait: () => sleep(RESEARCH_POLL),
  });

  return loaded;
}

export async function waitForGraphInputs({
  initial,
  researchId,
  scope,
}: {
  initial: GoalCurriculumInputs;
  researchId?: string | null;
  scope: CurriculumScope;
}): Promise<GoalCurriculumInputs | null> {
  const inputs = await waitForAnswers({ goalId: initial.goal.id, scope });

  if (!inputs || !researchId || inputs.hasPlanGraph) {
    return inputs;
  }

  if (inputs.hasMaterial) {
    return waitForReading({ inputs, researchId });
  }

  if (inputs.goal.kind === "learn" && !inputs.productChecked) {
    return waitForProductDecision({ inputs, researchId });
  }

  return inputs;
}

export async function loadGoalReferences({
  inputs,
  researchId,
}: {
  inputs: GoalCurriculumInputs;
  researchId?: string | null;
}): Promise<GoalCurriculumInputs["references"]> {
  if (!researchId || inputs.goal.kind !== "learn" || inputs.hasMaterial || inputs.hasPlanGraph) {
    return inputs.references;
  }

  const researched = await loadResearchedInputs({ inputs, researchId });

  // Material uploaded while research ran is the learner's own, never a shared plan's reference.
  return researched && !researched.hasMaterial ? researched.references : inputs.references;
}
