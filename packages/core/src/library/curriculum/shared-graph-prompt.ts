import { type SkillGraphParams } from "@zoonk/ai/tasks/curriculum/skill-graph-calls";
import { WORK_FIELDS } from "@zoonk/ai/tasks/items/work-fields";
import { type GoalKind } from "@zoonk/db";
import { isCountryCode } from "@zoonk/utils/countries";
import { getString, isJsonObject } from "@zoonk/utils/json";
import { LANGUAGE_CODE_PATTERN, getLanguageName } from "@zoonk/utils/languages";
import { z } from "zod";
import { type OnboardingQuestion } from "../../view-models/onboarding/onboarding-contract";
import { getFollowUps, isClassTest } from "../../view-models/onboarding/onboarding-steps";
import { type CurriculumScope } from "./curriculum-scope";
import { type GoalCurriculumInputs } from "./goal-curriculum-inputs";

const PRIVATE_GRAPH_QUESTIONS: OnboardingQuestion[] = [
  "followUps",
  "level",
  "purpose",
  "role",
  "reason",
  "target",
];

type GraphPrompt = Omit<SkillGraphParams, "analytics" | "model" | "reasoning" | "useFallback">;

/**
 * Content other learners reuse may reach providers that train on prompts, so it reads only facts
 * that can't hold a learner's words: a typed or edited answer (a position, a reason, the goal's
 * title) never shapes it, and a value outside its fact's shape is dropped.
 */
const SHARED_FACTS = {
  examMonth: z.int().min(1).max(12),
  examYear: z.int(),
  field: z.enum(WORK_FIELDS),
  materialIntent: z.enum(["exam", "understand"]),
  nativeLanguage: z.string().regex(LANGUAGE_CODE_PATTERN),
};

/** `contentCountry` is the goal's own column, never a key of `details`, which clients can send. */
export function toSharedContext(
  details: Record<string, unknown>,
  { contentCountry }: { contentCountry?: string | null } = {},
): string | undefined {
  const facts = Object.entries(SHARED_FACTS).flatMap(([key, schema]) => {
    const fact = schema.safeParse(details[key]);
    return fact.success ? [[key, fact.data] as const] : [];
  });

  const country = contentCountry && isCountryCode(contentCountry) ? contentCountry : null;
  const shared = country ? [...facts, ["contentCountry", country] as const] : facts;

  return shared.length > 0 ? JSON.stringify(Object.fromEntries(shared)) : undefined;
}

/**
 * The exam's notice names it once one is linked; until then, the exam onboarding understood
 * without asking about it. A class's own test, or a goal its follow-up answers narrowed, may have
 * only its class's name for it, so it gets none and its classifier's subject names it.
 */
export function toExamIdentity({
  details,
  exams,
}: {
  details: unknown;
  exams: readonly { name: string }[];
}): string | null {
  const understood =
    isJsonObject(details) && !isClassTest(details) && getFollowUps(details).length === 0;

  const said = understood ? getString(details, "examName") : null;

  return exams[0]?.name ?? (said?.trim() || null);
}

/** A language goal's content is shared by the language it teaches, named in the learner's. */
export function toLanguageGoal({
  language,
  targetLanguage,
}: {
  language: string;
  targetLanguage: string;
}): string {
  return getLanguageName({ targetLanguage, userLanguage: language });
}

/** What names a built goal's shared content; the learner can rename the goal, so never its title. */
export function toSharedGoalName({
  exams,
  goal,
  language,
}: {
  exams: readonly { name: string }[];
  goal: { details: unknown; kind: GoalKind; targetLanguage: string | null };
  language: string;
}): string | null {
  if (goal.kind === "exam") {
    return toExamIdentity({ details: goal.details, exams });
  }

  return goal.kind === "language" && goal.targetLanguage
    ? toLanguageGoal({ language, targetLanguage: goal.targetLanguage })
    : null;
}

type FollowUpInputs = Pick<
  GoalCurriculumInputs,
  "followUps" | "goal" | "hasMaterial" | "sourceCourse" | "startedCourse"
>;

/**
 * The scope classifier reads a goal's follow-up answers, unless a started course, the language it
 * teaches or the learner's own material decides the scope first.
 */
export function isScopeReadingFollowUps(inputs: FollowUpInputs): boolean {
  return (
    inputs.followUps.length > 0 &&
    !inputs.hasMaterial &&
    !(inputs.startedCourse ?? inputs.sourceCourse) &&
    !(inputs.goal.kind === "language" && inputs.goal.targetLanguage)
  );
}

type ScopedInputs = Pick<
  GoalCurriculumInputs,
  "examIdentity" | "goal" | "graphPrompt" | "hasMaterial" | "sharedContext" | "startedCourse"
>;

export function isSharedExamGraph({
  inputs,
  scope,
}: {
  inputs: ScopedInputs;
  scope: Pick<CurriculumScope, "ownerId">;
}): boolean {
  return (
    inputs.goal.kind === "exam" &&
    !inputs.hasMaterial &&
    !inputs.startedCourse &&
    !inputs.graphPrompt.lessonBudget &&
    scope.ownerId === null
  );
}

export function getGraphQuestions({
  inputs,
  scope,
}: {
  inputs: GoalCurriculumInputs;
  scope: Pick<CurriculumScope, "ownerId">;
}): OnboardingQuestion[] {
  if (inputs.unansweredQuestions.includes("contentCountry")) {
    return ["contentCountry"];
  }

  if (inputs.hasMaterial || scope.ownerId) {
    return inputs.goal.kind === "exam" && inputs.hasMaterial
      ? [...PRIVATE_GRAPH_QUESTIONS, "targetDate"]
      : PRIVATE_GRAPH_QUESTIONS;
  }

  const shared: OnboardingQuestion[] =
    inputs.goal.kind === "language" || isSharedExamGraph({ inputs, scope })
      ? []
      : ["purpose", "level"];

  return isScopeReadingFollowUps(inputs) ? [...shared, "followUps"] : shared;
}

/** The only answers the build waits for. Any other one it reads rebuilds the plan. */
const AWAITED_QUESTIONS: ReadonlySet<OnboardingQuestion> = new Set(["level", "purpose"]);

export function isAwaitingGraphAnswers(input: {
  inputs: GoalCurriculumInputs;
  scope: Pick<CurriculumScope, "ownerId">;
}): boolean {
  const read = new Set(getGraphQuestions(input));

  return input.inputs.unansweredQuestions.some(
    (question) => AWAITED_QUESTIONS.has(question) && read.has(question),
  );
}

function toSharedGoal({ generalGoal }: Pick<CurriculumScope, "generalGoal">): string {
  if (!generalGoal) {
    throw new Error("A shared scope is named by its general goal, never the learner's title");
  }

  return generalGoal;
}

function withCountryContext({
  context,
  scope,
}: {
  context?: string;
  scope: Pick<CurriculumScope, "country">;
}): string | undefined {
  return scope.country
    ? [context, `Content country: ${scope.country}`].filter(Boolean).join("\n")
    : context;
}

export function toScopedGraphPrompt({
  inputs,
  scope,
}: {
  inputs: ScopedInputs;
  scope: Pick<CurriculumScope, "audience" | "country" | "generalGoal" | "ownerId">;
}): GraphPrompt {
  // A private course has no next level to continue at, so its path stays whole.
  if (scope.ownerId) {
    return {
      ...inputs.graphPrompt,
      context: withCountryContext({ context: inputs.graphPrompt.context, scope }),
      country: scope.country,
      courseLevel: undefined,
      hasMaterial: inputs.hasMaterial,
      practitioner: scope.audience === "practitioner",
    };
  }

  if (isSharedExamGraph({ inputs, scope })) {
    return {
      ...inputs.graphPrompt,
      context: withCountryContext({ scope }),
      country: scope.country,
      goal: inputs.examIdentity ?? toSharedGoal(scope),
      ownLevel: undefined,
      practitioner: scope.audience === "practitioner",
      purpose: undefined,
    };
  }

  return {
    ...inputs.graphPrompt,
    context: withCountryContext({ context: inputs.sharedContext, scope }),
    country: scope.country,
    goal: toSharedGoal(scope),
    practitioner: scope.audience === "practitioner",
    // A language's level test places each learner, and rewrites their level while this graph is built.
    ...(inputs.goal.kind === "language" && { ownLevel: undefined, purpose: undefined }),
  };
}
