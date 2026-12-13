import "server-only";
import { type Goal } from "@zoonk/db";
import { cacheTag } from "next/cache";
import { getExamBlueprintCacheTag } from "../../cache/tags";
import { getExamDocument } from "../../exams/exam-document";
import {
  getGoalContentLanguage,
  inLearnerScript,
} from "../../language/reading-script/_utils/learner-script";
import { readSharedExams } from "../../plans/_utils/shared-exams";
import { getPathGoalPreparation } from "../../preparation/get-goal-preparation";
import { resolveViewGoal } from "../_utils/resolve-view-goal";
import { buildSyllabus } from "./_utils/build-syllabus";
import { readSyllabusInput } from "./_utils/read-syllabus-input";
import {
  type PathSyllabusView,
  type SyllabusView,
  pathSyllabusViewSchema,
} from "./syllabus-contract";

async function loadSections(goal: Pick<Goal, "id" | "kind">) {
  if (goal.kind !== "exam") {
    return null;
  }

  const result = await getPathGoalPreparation(goal.id);
  return result.status === "ready" ? result.preparation.sections : null;
}

export type SyllabusViewResult =
  | { status: "noGoal" | "notFound" | "unauthorized" }
  | { status: "ready"; syllabus: SyllabusView };

/** Requires goal ownership; returns not-found without a plan and shares the public syllabus contract. */
async function readSyllabus(input: { goalId?: string }): Promise<SyllabusViewResult> {
  const resolved = await resolveViewGoal(input.goalId);

  if (resolved.status !== "ready") {
    return resolved;
  }

  const { goal } = resolved;

  if (goal.examBlueprintId) {
    cacheTag(getExamBlueprintCacheTag(goal.examBlueprintId));
  }

  const [syllabusInput, sections, shared] = await Promise.all([
    readSyllabusInput(goal.userId, goal.id),
    loadSections(goal),
    readSharedExams(goal),
  ]);

  if (!syllabusInput) {
    return { status: "notFound" };
  }

  const result: SyllabusViewResult = {
    status: "ready",
    syllabus: {
      examDocument: getExamDocument(goal),
      goal: { displayName: goal.displayName, id: goal.id, kind: goal.kind, title: goal.title },
      knownTopicsReturn: "practice",
      sharedExams: shared.exams,
      ...buildSyllabus({ ...syllabusInput, sections, shared }),
    },
  };

  return inLearnerScript(result, {
    language: getGoalContentLanguage(goal),
    learnerText: ["displayName"],
    userId: goal.userId,
  });
}

export async function getPathSyllabusView(
  input: { goalId?: string } = {},
): Promise<
  Exclude<SyllabusViewResult, { status: "ready" }> | { syllabus: PathSyllabusView; status: "ready" }
> {
  "use cache: private";

  const result = await readSyllabus(input);

  return result.status === "ready"
    ? { status: "ready", syllabus: pathSyllabusViewSchema.parse(result.syllabus) }
    : result;
}
