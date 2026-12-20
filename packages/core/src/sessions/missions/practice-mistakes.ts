import "server-only";
import { type Goal, prisma } from "@zoonk/db";
import { getActivityDay } from "../../learner/_utils/activity-day";
import { openVisibleMistakeWhere } from "../../mistakes/_utils/visible-mistake";
import { loadPracticeMistakes } from "../../mistakes/mistake-practice-eligibility";
import { loadNotebookSkillIds } from "../../mistakes/notebook-skills";
import { QUESTION_CAP } from "../question-cap";
import { type MissionPick } from "./catalog";
import { loadDayActivity } from "./goal-mission-activity";

/** More mistakes than this to fix make practicing them one of the day's missions. */
const MANY_MISTAKES = 20;

const PICK: MissionPick = {
  anchor: {},
  detail: { count: QUESTION_CAP },
  kind: "practiceMistakes",
  opens: { kind: "mistakePractice" },
  total: QUESTION_CAP,
};

/**
 * One practice round of the goal's mistakes, while more than twenty wait in its notebook. Those it
 * practiced today still count, so practicing them doesn't take the mission away before the day saves
 * it.
 */
export async function practiceMistakesCandidate({
  goal,
  now,
}: {
  goal: Goal;
  now: Date;
}): Promise<MissionPick | null> {
  const { userId } = goal;
  const localDate = getActivityDay({ finishedAt: now, goal });

  const [skillIds, { mistakes: practiced }] = await Promise.all([
    loadNotebookSkillIds({ goalId: goal.id, userId }),
    loadDayActivity({ goal, localDate, picks: [PICK] }),
  ]);

  const open = await prisma.mistake.count({
    where: { ...openVisibleMistakeWhere, skillId: { in: skillIds }, userId },
  });

  // Most learners stop here: telling which mistakes practice can still ask reads their questions.
  if (practiced + open <= MANY_MISTAKES) {
    return null;
  }

  const practicable = await loadPracticeMistakes({ skillIds, userId });

  return practiced + practicable.length > MANY_MISTAKES ? PICK : null;
}
