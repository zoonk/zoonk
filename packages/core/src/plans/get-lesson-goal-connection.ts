import "server-only";
import { prisma } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { readActiveGoal } from "../learner/facts/learning-profile";
import { getLearnerSession } from "../users/get-session";
import { findGoalConnection } from "./goal-connections";
import { loadGoalConnections } from "./load-goal-connections";

/**
 * What a lesson settles in the signed-up learner's active goal, when that goal asks one narrow
 * question; null otherwise. The lesson's tutor offers to explain it only then, and guests have no
 * tutor.
 */
export async function getLessonGoalConnection({
  lessonId,
}: {
  lessonId: string;
}): Promise<string | null> {
  "use cache: private";

  const session = isUuid(lessonId) ? await getLearnerSession() : null;

  if (!session || session.user.isAnonymous) {
    return null;
  }

  const goal = await readActiveGoal(session);
  const connections = await loadGoalConnections(goal);

  if (connections.size === 0) {
    return null;
  }

  const skills = await prisma.orm.public.LessonSkill.where({ lessonId })
    .orderBy((row) => row.createdAt.asc())
    .select("skillId")
    .all();

  return findGoalConnection({ connections, skillIds: skills.map((skill) => skill.skillId) });
}
