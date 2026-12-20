import { isOccasionPurpose } from "@zoonk/utils/goal-purpose";
import { type SkillGraphParams } from "../skill-graph-calls";

export type BoundedPathParams = Pick<
  SkillGraphParams,
  "breadth" | "goalKind" | "hasMaterial" | "product" | "purpose"
>;

/**
 * A learn goal about one bounded thing inside a subject, or bounded by an occasion, gets a path that
 * starts on what it asks. The learner's material and a product keep their own shapes, and a career
 * change is a field.
 */
export function buildsBoundedPath({
  breadth,
  goalKind,
  hasMaterial,
  product,
  purpose,
}: BoundedPathParams): boolean {
  return (
    goalKind === "learn" &&
    (breadth === "bounded" || isOccasionPurpose(purpose)) &&
    !hasMaterial &&
    !product &&
    purpose !== "careerChange"
  );
}

export function getGraphCourseLevel(
  params: BoundedPathParams & Pick<SkillGraphParams, "courseLevel">,
) {
  return params.goalKind === "learn" && !buildsBoundedPath(params) ? params.courseLevel : undefined;
}
