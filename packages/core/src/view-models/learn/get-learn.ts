import "server-only";
import { type Allowance } from "../../entitlements/contract";
import { type ExamMomentView } from "../../exams/view/exam-view-contract";
import {
  getGoalContentLanguage,
  inLearnerScript,
} from "../../language/reading-script/_utils/learner-script";
import { readGoalStops, readStudiedGoal } from "../../learner/facts/goal-next";
import { type GoalUploadRequest } from "../../library/sources/goal-upload-request";
import { type TodayStudySessionInput } from "../../sessions/contract";
import { type GoalDayAdmission, admitGoalDay, toPreparingGoal } from "../_utils/admit-goal-day";
import { loadGoalDay, loadLessonStatus } from "../_utils/goal-day";
import { readLearnPath } from "./_utils/learn-path";
import { pickCover, pickQuietRow } from "./_utils/pick-home";
import { type LearnView } from "./learn-contract";

export type GoalLearnView = LearnView & {
  allowance: Allowance | null;
  /** The exam's eve, its day and what follows it; null on every other day. */
  exam: ExamMomentView | null;
  /** The document research couldn't read, asked of the learner until they upload or dismiss it. */
  uploadRequest: GoalUploadRequest | null;
};

export type GoalLearnResult =
  | Exclude<GoalDayAdmission, { status: "admitted" }>
  | { learn: GoalLearnView; status: "ready" };

type Admitted = Extract<GoalDayAdmission, { status: "admitted" }>["owned"];

async function readAdmittedLearn({
  owned,
  timeZone,
}: {
  owned: Admitted;
  timeZone?: string;
}): Promise<GoalLearnResult> {
  const { goal, now } = await readStudiedGoal(owned.goal, timeZone);
  const { id, timezone: zone, userId } = goal;

  const [path, loaded] = await Promise.all([
    readLearnPath(userId, id, zone),
    loadGoalDay({ goal, next: readGoalStops(userId, id, zone), now }),
  ]);

  if (!path || !loaded) {
    return toPreparingGoal(goal);
  }

  const { day, pronunciationDue } = loaded;
  const { mistakes, returning, ...shown } = path;
  const cover = pickCover({ ...day, next: path.next });

  return {
    learn: {
      ...day,
      ...shown,
      cover,
      lessonStatus: await loadLessonStatus([...(path.stage?.stops ?? []), returning]),
      quiet: pickQuietRow({
        ...day,
        cover,
        mistakes,
        next: path.next,
        pronunciationDue,
        returning,
      }),
    },
    status: "ready",
  };
}

/**
 * Learn for the signed-in learner's goal: what comes next, the stage they're in, the road around it
 * and the day's facts. It makes no write: a stop's start makes the day's record.
 */
export async function getLearn(input: TodayStudySessionInput): Promise<GoalLearnResult> {
  "use cache: private";

  const admission = await admitGoalDay(input.goalId);

  if (admission.status !== "admitted") {
    return admission;
  }

  const { goal, userId } = admission.owned;

  return inLearnerScript(
    await readAdmittedLearn({ owned: admission.owned, timeZone: input.timeZone }),
    { language: getGoalContentLanguage(goal), learnerText: ["displayName"], userId },
  );
}
