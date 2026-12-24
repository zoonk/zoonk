import { getGivePracticePath, getSkillPlanPath } from "@/lib/school-paths";

/**
 * Where a teacher goes to teach one skill again after a test: a class on it when half the class or more needs
 * it, and practice for the few who do, ready to give, when it's fewer.
 */
export function getTeachAgainPath({
  of,
  ...needs
}: {
  classId: string;
  classSubjectId: string;
  /** How many took the test. */
  of: number;
  /** Those it's for. */
  personIds: readonly string[];
  skillId: string;
}) {
  return needs.personIds.length * 2 < of ? getGivePracticePath(needs) : getSkillPlanPath(needs);
}
