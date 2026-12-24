import { getGivePracticePath } from "@/lib/school-paths";

/**
 * Where a teacher goes to teach one skill to the students who need it, after a test: today, practice on it
 * for them, ready to give.
 */
export function getTeachAgainPath(needs: {
  classId: string;
  classSubjectId: string;
  /** Those it's for. */
  personIds: readonly string[];
  skillId: string;
}) {
  return getGivePracticePath(needs);
}
