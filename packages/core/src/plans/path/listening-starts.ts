import "server-only";
import { type Goal } from "@zoonk/db";
import { namesMatch } from "../../exams/_utils/name-match";
import { loadListeningExam } from "../../exams/listening/listening-exam";
import { getListeningSkillIds } from "../../exams/listening/listening-skills";
import { getKnownSubjects, getOwnLevel } from "../../learner/placement/placement-contract";
import { getLevelFloor } from "../_utils/level-bands";
import { getAreasOf } from "./graph-areas";
import { type PlanGraph } from "./plan-state";

/**
 * A language exam's listening areas a new plan starts past the basics of: every one when the
 * learner's own level covers them, or the ones they said they know well. Placement still confirms.
 */
export async function listListeningPastBasicsAreas({
  goal,
  graph,
}: {
  goal: Pick<Goal, "details" | "id">;
  graph: PlanGraph;
}): Promise<string[]> {
  const levelCovers = getLevelFloor(getOwnLevel({ goal })) !== null;
  const known = getKnownSubjects(goal);

  if (!levelCovers && known.length === 0) {
    return [];
  }

  const listening = getListeningSkillIds({ exam: await loadListeningExam(goal.id), graph });

  return [...getAreasOf({ graph, skillIds: listening })].filter(
    (area) => levelCovers || known.some((subject) => namesMatch(area, subject)),
  );
}
