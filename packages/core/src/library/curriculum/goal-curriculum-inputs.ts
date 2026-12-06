import { buildsBoundedPath } from "@zoonk/ai/tasks/curriculum/_utils/bounded-path";
import "server-only";
import { formatExamOutline } from "@zoonk/ai/tasks/curriculum/exam-outline";
import { type SkillGraphParams } from "@zoonk/ai/tasks/curriculum/skill-graph-calls";
import { type Course, type Goal } from "@zoonk/db";
import { type JsonObject, isJsonObject } from "@zoonk/utils/json";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { getGoalContentCountry } from "../../goals/_utils/goal-content-country";
import { unpinnedCourseSourceId } from "../../goals/course-start-details";
import { readBreadth } from "../../goals/goal-breadth";
import { loadGoalLevelDetails } from "../../language/levels/current-language-level";
import { getKnownSubjects, getOwnLevel } from "../../learner/placement/placement-contract";
import { isOwnMaterialTest } from "../../learner/placement/placement-material";
import { usesTools } from "../../plans/_utils/plan-tools";
import { toIsoDate } from "../../plans/planner/plan-calendar";
import { parsePlanGraph } from "../../plans/planner/plan-state";
import { type OnboardingQuestion } from "../../view-models/onboarding/onboarding-contract";
import {
  getFollowUpQuestions,
  getMissingQuestions,
  isClassTest,
} from "../../view-models/onboarding/onboarding-steps";
import { getContentCountryScope } from "../content-country";
import { type CandidateExam, toGoalCandidateExams } from "../exams/candidate-exams";
import { readLearnerExamStructure } from "../exams/words/learner-exam";
import { type GoalProduct, toGoalProduct } from "../products/goal-product";
import { loadGoalMaterial } from "../sources/goal-material";
import {
  type MaterialSource,
  formatMaterialOverview,
  toMaterialPages,
} from "../sources/material-pages";
import { type StartedCourse, toStartedCourse } from "./course-start-graph";
import { type ExamWording, loadCurriculumGoal } from "./curriculum-goal";
import { toExamOutline } from "./exam-curriculum-outline";
import { getGoalCourseLevel } from "./goal-course-level";
import { listGoalReferences } from "./goal-references";
import { getLessonBudget } from "./lesson-budget";
import { toExamIdentity, toSharedContext } from "./shared-graph-prompt";

type GraphPrompt = Omit<SkillGraphParams, "analytics" | "model" | "reasoning" | "useFallback">;

type Details = Record<string, unknown>;

const PURPOSES = ["overview", "deep", "work", "careerChange", "refresh"] as const;

const SYLLABUS_PURPOSES = new Set<(typeof PURPOSES)[number]>(["deep", "careerChange"]);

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
  examIdentity: string | null;
  exams: CandidateExam[];
  blueprintReference: { text: string; title: string } | null;
  references: { text: string; title: string }[];
  /** Its reading asked the learner follow-up questions, which only a private graph reads. */
  asksFollowUps: boolean;
  hasMaterial: boolean;
  /** A test the learner's own teacher or course sets, which only their class describes. */
  classTest: boolean;
  hasPlanGraph: boolean;
  usesTools: boolean;
  unansweredQuestions: OnboardingQuestion[];
  isGuest: boolean;
  knownSubjects: string[];
  ownMaterialTest: boolean;
  /** Research decided whether the goal is about a product, linked or not; the graph waits for it. */
  productChecked: boolean;
  product: GoalProduct | null;
  sourceCourse?: (StartedCourse & Pick<Course, "format">) | null;
  startedCourse: StartedCourse | null;
};

function readChoice<T extends string>({
  allowed,
  value,
}: {
  allowed: readonly T[];
  value: unknown;
}) {
  return allowed.find((choice) => choice === value);
}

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
  const purpose = readChoice({ allowed: PURPOSES, value: details.purpose });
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

function getUnansweredQuestions(
  goal: Pick<Goal, "kind" | "targetDate">,
  details: Details,
): OnboardingQuestion[] {
  if (typeof details.onboardingId !== "string") {
    return [];
  }

  return getMissingQuestions({
    details,
    kind: goal.kind,
    targetDate: goal.targetDate ? toIsoDate(goal.targetDate) : null,
  });
}

export type ReferenceSyllabusNeed = "awaitingPurpose" | "needed" | "notNeeded";

export function getReferenceSyllabusNeed(
  goal: Pick<Goal, "details" | "kind" | "targetDate">,
): ReferenceSyllabusNeed {
  if (goal.kind !== "learn") {
    return "notNeeded";
  }

  const details = isJsonObject(goal.details) ? goal.details : {};
  const purpose = readChoice({ allowed: PURPOSES, value: details.purpose });
  const breadth = readBreadth(details.breadth);

  if (!purpose && getUnansweredQuestions(goal, details).includes("purpose")) {
    return "awaitingPurpose";
  }

  // A field's syllabus is what a bounded goal leaves out, and the coverage check would add it back.
  if (!purpose || buildsBoundedPath({ breadth, goalKind: goal.kind, purpose })) {
    return "notNeeded";
  }

  return SYLLABUS_PURPOSES.has(purpose) ? "needed" : "notNeeded";
}

function toSourceCourse(
  course: Pick<Course, "format" | "id" | "title" | "userId"> | null,
  country: string | null,
) {
  return (
    course && {
      country,
      format: course.format,
      id: course.id,
      ownerId: course.userId,
      title: course.title,
    }
  );
}

async function readCurriculumInputs({
  goalId,
  wording,
}: {
  goalId: string;
  wording: ExamWording;
}): Promise<GoalCurriculumInputs | null> {
  const goal = await loadCurriculumGoal({ goalId, wording });

  if (!goal || goal.kind === "explain") {
    return null;
  }

  const { examBlueprint } = goal;

  const [references, material, details] = await Promise.all([
    listGoalReferences({ goalId, productId: goal.productId }),
    loadGoalMaterial(goalId),
    loadGoalLevelDetails(goal),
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
    asksFollowUps: getFollowUpQuestions(details).length > 0,
    blueprintReference: blueprint,
    classTest: goal.kind === "exam" && isClassTest(details),
    examIdentity: goal.kind === "exam" ? toExamIdentity({ details, exams }) : null,
    exams,
    goal: {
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
      goal: goal.prompt,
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
    hasPlanGraph: parsePlanGraph(goal.plan?.graph).skills.length > 0,
    isGuest: goal.user.isAnonymous,
    knownSubjects: getKnownSubjects(goal),
    ownMaterialTest: isOwnMaterialTest(examBlueprint),
    product,
    productChecked: goal.productCheckedAt !== null,
    references: coverageReferences,
    sharedContext: toSharedContext(details),
    sourceCourse: toSourceCourse(source, country),
    startedCourse: toStartedCourse({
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

/** Internal workflow bridge: the public boundary must already have authorized the goal. */
export function loadGoalCurriculumInputs(goalId: string): Promise<GoalCurriculumInputs | null> {
  return readCurriculumInputs({ goalId, wording: "read" });
}

/**
 * The same inputs for the run that builds and saves the goal's graph: throws on exam text nobody
 * wrote in the goal's language yet, instead of building from the documents' wording.
 */
export function loadGraphCurriculumInputs(goalId: string): Promise<GoalCurriculumInputs | null> {
  return readCurriculumInputs({ goalId, wording: "store" });
}
