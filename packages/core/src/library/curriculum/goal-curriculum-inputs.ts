import { buildsBoundedPath } from "@zoonk/ai/tasks/curriculum/_utils/bounded-path";
import "server-only";
import { formatExamOutline } from "@zoonk/ai/tasks/curriculum/exam-outline";
import { type SkillGraphParams } from "@zoonk/ai/tasks/curriculum/skill-graph-calls";
import { type Course, type Goal } from "@zoonk/db";
import { readGoalPurpose } from "@zoonk/utils/goal-purpose";
import { type JsonObject, isJsonObject } from "@zoonk/utils/json";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { getGoalContentCountry } from "../../goals/_utils/goal-content-country";
import { unpinnedCourseSourceId } from "../../goals/course-start-details";
import { findGoalClarifications } from "../../goals/find-goal-clarifications";
import { readBreadth } from "../../goals/goal-breadth";
import { type GoalClarification, composeGoalWords } from "../../goals/goal-clarifications";
import { loadGoalLevelDetails } from "../../language/levels/current-language-level";
import { getKnownSubjects, getOwnLevel } from "../../learner/placement/placement-contract";
import { isOwnMaterialTest } from "../../learner/placement/placement-material";
import { usesTools } from "../../plans/_utils/goal-uses-tools";
import { toIsoDate } from "../../plans/path/plan-date";
import { parsePlanGraph } from "../../plans/path/plan-state";
import { type OnboardingQuestion } from "../../view-models/onboarding/onboarding-contract";
import { getMissingQuestions, isPlanQuestion } from "../../view-models/onboarding/onboarding-steps";
import { getContentCountryScope } from "../content-country";
import { type CandidateExam, toGoalCandidateExams } from "../exams/candidate-exams";
import { readLearnerExamStructure } from "../exams/words/learner-exam";
import { type CourseReaders, toCourseReaders } from "../private-to";
import { type GoalProduct, toGoalProduct } from "../products/goal-product";
import { loadGoalMaterial } from "../sources/goal-material";
import {
  type MaterialSource,
  formatMaterialOverview,
  toMaterialPages,
} from "../sources/material-pages";
import { type StartedCourse, toStartedCourse } from "./course-start-graph";
import { loadCurriculumGoal } from "./curriculum-goal";
import { toExamOutline } from "./exam-curriculum-outline";
import { getGoalCourseLevel } from "./goal-course-level";
import { listGoalReferences } from "./goal-references";
import { getLessonBudget } from "./lesson-budget";
import { loadPlanCourses } from "./load-plan-courses";
import { type PlanCourse } from "./plan-courses";
import { toExamIdentity, toSharedContext } from "./shared-graph-prompt";

type GraphPrompt = Omit<SkillGraphParams, "analytics" | "model" | "reasoning" | "useFallback">;

type Details = Record<string, unknown>;

const OMITTED_CONTEXT_FIELDS = new Set([
  "answered",
  "breadth",
  "courseLevel",
  "courseStart",
  "level",
  "onboardingId",
  "onboardingPlace",
  "purpose",
]);

export type GoalCurriculumInputs = {
  goal: Pick<
    Goal,
    | "audience"
    | "contentCountry"
    | "examBlueprintId"
    | "id"
    | "kind"
    | "language"
    | "prompt"
    | "targetLanguage"
    | "title"
    | "userId"
  >;
  graphPrompt: GraphPrompt;
  sharedContext: string | undefined;
  /** The goal is a company's answer to what the learner brought: its course may still be named. */
  fromCompany?: boolean;
  examIdentity: string | null;
  exams: CandidateExam[];
  blueprintReference: { text: string; title: string } | null;
  references: { text: string; title: string }[];
  /** What onboarding asked about the learner's words before the goal existed, and their answers. */
  clarifications: GoalClarification[];
  hasMaterial: boolean;
  hasPlanGraph: boolean;
  /** A learn goal written again keeps the courses its plan teaches in. */
  planCourses: PlanCourse[];
  usesTools: boolean;
  unansweredQuestions: OnboardingQuestion[];
  isGuest: boolean;
  /** Its course is an instrument's, which code wrote whole: nothing is left to write for its plan. */
  isInstrumentPlan: boolean;
  knownSubjects: string[];
  ownMaterialTest: boolean;
  /** Research decided whether the goal is about a product, linked or not; the graph waits for it. */
  productChecked: boolean;
  product: GoalProduct | null;
  sourceCourse?: (StartedCourse & Pick<Course, "format">) | null;
  startedCourse: StartedCourse | null;
};

const MAX_MATERIAL_OVERVIEW = 12_000;

function toContext({
  details,
  material,
}: {
  details: Record<string, unknown>;
  material: MaterialSource[];
}): string | undefined {
  const rest = Object.entries(details).filter(([key]) => !OMITTED_CONTEXT_FIELDS.has(key));
  const said = rest.length > 0 ? JSON.stringify(Object.fromEntries(rest)) : null;

  const index = formatMaterialOverview({
    maxCharacters: MAX_MATERIAL_OVERVIEW,
    pages: toMaterialPages(material),
  });

  const parts = [said, index && `The learner's own material, page by page:\n${index}`];
  const context = parts.filter(Boolean).join("\n\n");

  return context || undefined;
}

/**
 * Older bounded goals may have researched a field's syllabus. Sending it to the coverage check
 * would add the field back to the path.
 */
function readLearnShape({
  details,
  hasMaterial,
  kind,
  product,
  references,
}: {
  details: JsonObject;
  hasMaterial: boolean;
  kind: GraphPrompt["goalKind"];
  product: GoalProduct | null;
  references: GoalCurriculumInputs["references"];
}) {
  const purpose = readGoalPurpose(details.purpose);
  const breadth = kind === "learn" ? readBreadth(details.breadth) : undefined;
  const bounded = buildsBoundedPath({ breadth, goalKind: kind, hasMaterial, product, purpose });

  return {
    breadth,
    courseLevel: bounded ? undefined : getGoalCourseLevel({ details, kind }),
    coverageReferences: bounded ? [] : references,
    purpose,
  };
}

function toLessonBudget({
  goal,
  hasMaterial,
}: {
  goal: Pick<Goal, "kind" | "targetDate" | "timezone">;
  hasMaterial: boolean;
}): number | null {
  if (goal.kind !== "exam" || !hasMaterial) {
    return null;
  }

  return getLessonBudget({
    targetDate: goal.targetDate,
    today: getDateInTimeZone({ date: new Date(), timeZone: goal.timezone ?? "UTC" }),
  });
}

/** A learner who went to lesson 1 first leaves the plan's questions for later: none is waited on. */
function getUnansweredQuestions(
  goal: Pick<Goal, "kind" | "targetDate"> & Partial<Pick<Goal, "questionsLaterAt">>,
  details: Details,
): OnboardingQuestion[] {
  if (typeof details.onboardingId !== "string") {
    return [];
  }

  const asked = { details, kind: goal.kind };
  const targetDate = goal.targetDate ? toIsoDate(goal.targetDate) : null;
  const missing = getMissingQuestions({ ...asked, targetDate });

  return goal.questionsLaterAt
    ? missing.filter((step) => !isPlanQuestion({ goal: asked, step }))
    : missing;
}

export type ReferenceSyllabusNeed = "needed" | "notNeeded";

/** The reading settles the purpose before the goal exists, so research never waits for it. */
export function getReferenceSyllabusNeed(
  goal: Pick<Goal, "details" | "kind">,
): ReferenceSyllabusNeed {
  if (goal.kind !== "learn") {
    return "notNeeded";
  }

  const details = isJsonObject(goal.details) ? goal.details : {};
  const purpose = readGoalPurpose(details.purpose);
  const breadth = readBreadth(details.breadth);

  // A field's syllabus is what a bounded goal leaves out, and the coverage check would add it back.
  if (!purpose || buildsBoundedPath({ breadth, goalKind: goal.kind, purpose })) {
    return "notNeeded";
  }

  // A university syllabus surveys a field, not a job: checked against one, a career change's path
  // gained the field's academic topics ahead of the work the role is hired for.
  return purpose === "deep" ? "needed" : "notNeeded";
}

function toSourceCourse(
  course: (Pick<Course, "format" | "id" | "title"> & CourseReaders) | null,
  scope: Pick<Goal, "audience" | "contentCountry">,
) {
  return (
    course && {
      audience: scope.audience,
      country: scope.contentCountry,
      format: course.format,
      id: course.id,
      title: course.title,
      ...toCourseReaders(course),
    }
  );
}

async function loadMaterialAndReferences({
  goalId,
  productId,
}: {
  goalId: string;
  productId: string | null;
}) {
  const material = await loadGoalMaterial(goalId);
  const ownMaterial = material.length > 0;
  const references = await listGoalReferences({ goalId, ownMaterial, productId });

  return { material, references };
}

export async function loadGoalCurriculumInputs(
  goalId: string,
): Promise<GoalCurriculumInputs | null> {
  const goal = await loadCurriculumGoal(goalId);

  if (!goal || goal.kind === "explain") {
    return null;
  }

  const { examBlueprint } = goal;

  const planGraph = parsePlanGraph(goal.plan?.graph);

  const [{ material, references }, details, planCourses, clarifications] = await Promise.all([
    loadMaterialAndReferences({ goalId, productId: goal.productId }),
    loadGoalLevelDetails(goal),
    loadPlanCourses({ goal, graph: planGraph }),
    findGoalClarifications(goal),
  ]);

  const outline = examBlueprint ? toExamOutline(examBlueprint) : undefined;
  const product = toGoalProduct(goal);

  const { breadth, courseLevel, coverageReferences, purpose } = readLearnShape({
    details,
    hasMaterial: material.length > 0,
    kind: goal.kind,
    product,
    references,
  });

  const blueprint =
    examBlueprint && outline
      ? { text: formatExamOutline(outline), title: examBlueprint.name }
      : null;

  const exams = toGoalCandidateExams({ blueprint: examBlueprint, kind: goal.kind });
  const source = unpinnedCourseSourceId(goal) ? goal.sourceCourse : null;

  const country = getContentCountryScope({
    country:
      goal.kind === "exam"
        ? (examBlueprint?.country ?? goal.contentCountry)
        : getGoalContentCountry({ existingCountry: goal.primaryCourse?.country, goal }),
    language: goal.language,
  });

  return {
    blueprintReference: blueprint,
    clarifications,
    examIdentity: goal.kind === "exam" ? toExamIdentity({ details, exams }) : null,
    exams,
    fromCompany: goal.organizationId !== null,
    goal: {
      audience: goal.audience,
      contentCountry: country,
      examBlueprintId: goal.examBlueprintId,
      id: goal.id,
      kind: goal.kind,
      language: goal.language,
      prompt: goal.prompt,
      targetLanguage: goal.targetLanguage,
      title: goal.title,
      userId: goal.userId,
    },
    graphPrompt: {
      breadth,
      context: toContext({ details, material }),
      courseLevel,
      examBlueprint: outline,
      goal: composeGoalWords({ clarifications, prompt: goal.prompt }),
      goalKind: goal.kind,
      language: goal.language,
      lessonBudget: toLessonBudget({ goal, hasMaterial: material.length > 0 }),
      ownLevel: getOwnLevel({ goal: { details } }) ?? undefined,
      product: product && {
        brand: product.brand,
        courseTitle: product.courseTitle,
        name: product.name,
      },
      purpose,
      targetLanguage: goal.targetLanguage ?? undefined,
    },
    hasMaterial: material.length > 0,
    hasPlanGraph: planGraph.skills.length > 0,
    isGuest: goal.user.isAnonymous,
    isInstrumentPlan: planGraph.courseOutline?.instrument !== undefined,
    knownSubjects: getKnownSubjects(goal),
    ownMaterialTest: isOwnMaterialTest(examBlueprint),
    planCourses,
    product,
    productChecked: goal.productCheckedAt !== null,
    references: coverageReferences,
    sharedContext: toSharedContext(details),
    sourceCourse: toSourceCourse(source, { audience: goal.audience, contentCountry: country }),
    startedCourse: toStartedCourse({
      audience: goal.audience,
      country,
      course: source ? null : goal.primaryCourse,
      details,
      kind: goal.kind,
    }),
    unansweredQuestions: getUnansweredQuestions(goal, details),
    usesTools: usesTools({
      examStructure: readLearnerExamStructure(examBlueprint),
      kind: goal.kind,
    }),
  };
}
