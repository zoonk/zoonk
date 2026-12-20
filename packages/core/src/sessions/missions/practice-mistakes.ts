import "server-only";
import { type Goal, prisma } from "@zoonk/db";
import { getStartOfLocalDay } from "@zoonk/utils/time-zone";
import { getActivityDay } from "../../learner/_utils/activity-day";
import { getAnswerTimeZone } from "../../learner/_utils/owned-goal";
import {
  openVisibleMistakeWhere,
  visibleMistakeWhere,
} from "../../mistakes/_utils/visible-mistake";
import { loadPracticeMistakes } from "../../mistakes/mistake-practice-eligibility";
import { loadNotebookSkillIds } from "../../mistakes/notebook-skills";
import { addDays } from "../../plans/path/plan-date";
import { QUESTION_CAP } from "../question-cap";
import { type MissionPick } from "./catalog";

/** More mistakes than this to fix make practicing them one of the day's missions. */
const MANY_MISTAKES = 20;

function countFixedToday({
  goal,
  now,
  skillIds,
}: {
  goal: Goal;
  now: Date;
  skillIds: readonly string[];
}): Promise<number> {
  const localDate = getActivityDay({ finishedAt: now, goal });
  const timeZone = getAnswerTimeZone({ goal });

  return prisma.mistake.count({
    where: {
      ...visibleMistakeWhere,
      fixedAt: {
        gte: getStartOfLocalDay({ localDate, timeZone }),
        lt: getStartOfLocalDay({ localDate: addDays(localDate, 1), timeZone }),
      },
      skillId: { in: [...skillIds] },
      status: "fixed",
      userId: goal.userId,
    },
  });
}

/**
 * One practice run of the goal's mistakes, while more than twenty wait in its notebook. Those fixed
 * today still count, so fixing them doesn't take the mission away before the day saves it.
 */
export async function practiceMistakesCandidate({
  goal,
  now,
}: {
  goal: Goal;
  now: Date;
}): Promise<MissionPick | null> {
  const { userId } = goal;
  const skillIds = await loadNotebookSkillIds({ goalId: goal.id, userId });

  const [fixed, open] = await Promise.all([
    countFixedToday({ goal, now, skillIds }),
    prisma.mistake.count({
      where: { ...openVisibleMistakeWhere, skillId: { in: skillIds }, userId },
    }),
  ]);

  // Most learners stop here: telling which mistakes practice can still ask reads their questions.
  if (fixed + open <= MANY_MISTAKES) {
    return null;
  }

  const practicable = await loadPracticeMistakes({ skillIds, userId });

  return fixed + practicable.length > MANY_MISTAKES
    ? {
        anchor: {},
        detail: { count: QUESTION_CAP },
        kind: "practiceMistakes",
        opens: { kind: "mistakePractice" },
        total: QUESTION_CAP,
      }
    : null;
}
