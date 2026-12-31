import { type Goal } from "@zoonk/db";
import { getString, isJsonObject } from "@zoonk/utils/json";
import { isJobExam } from "../../view-models/onboarding/onboarding-steps";

/** The job a goal's exam is for, in the learner's words; null for other exams and while unsaid. */
export function readExamJob({ details, kind }: Pick<Goal, "details" | "kind">): string | null {
  const said = isJsonObject(details) ? details : {};
  return isJobExam({ details: said, kind }) ? getString(said, "targetPosition") : null;
}
