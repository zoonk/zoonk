import "server-only";
import { type Goal } from "@zoonk/db";
import { getActivityDay } from "../../learner/_utils/activity-day";
import {
  type PracticeMistake,
  loadPracticeMistakes,
} from "../../mistakes/mistake-practice-eligibility";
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

async function loadGoalMistakes(goal: Goal): Promise<PracticeMistake[]> {
  const skillIds = await loadNotebookSkillIds({ goal });
  return loadPracticeMistakes({ goal, skillIds });
}

/** How many of the goal's mistakes the learner practiced on a local day, on whichever screen. */
export async function countPracticedMistakes({
  client,
  goal,
  localDate,
}: Pick<Parameters<typeof loadDayActivity>[0], "client" | "goal" | "localDate">): Promise<number> {
  const { mistakes } = await loadDayActivity({ client, goal, localDate, picks: [PICK] });
  return mistakes;
}

/**
 * One practice round of the goal's mistakes, while more than twenty wait in its notebook. Those it
 * practiced today still count, so practicing them doesn't take the mission away before the day saves
 * it.
 */
export async function practiceMistakesCandidate({
  goal,
  now,
  readMistakes = () => loadGoalMistakes(goal),
}: {
  goal: Goal;
  now: Date;
  /** A GET's cached read of the mistakes practice can ask; without it, they're read fresh. */
  readMistakes?: () => Promise<readonly PracticeMistake[]>;
}): Promise<MissionPick | null> {
  const localDate = getActivityDay({ finishedAt: now, goal });

  const [mistakes, practiced] = await Promise.all([
    readMistakes(),
    countPracticedMistakes({ goal, localDate }),
  ]);

  return practiced + mistakes.length > MANY_MISTAKES ? PICK : null;
}
