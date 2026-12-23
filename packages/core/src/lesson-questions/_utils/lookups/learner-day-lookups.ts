import "server-only";
import { type GoalTutorLookUpResult } from "@zoonk/ai/tasks/tutor/goal-tutor-lookup";
import { type GoalTutorPage, type TutorLink } from "@zoonk/ai/tasks/tutor/goal-tutor-pages";
import { prisma } from "@zoonk/db";
import { getActivityDay } from "../../../learner/_utils/activity-day";
import { getWeeklyRecap } from "../../../milestones/get-weekly-recap";
import { type WeekNumbers } from "../../../milestones/weekly-recap";
import { toIsoDate } from "../../../plans/path/plan-date";
import { getUserProgress } from "../../../progress/progress-metrics";
import { type GoalMission } from "../../../sessions/missions/goal-mission-view";
import { loadGoalMissions } from "../../../sessions/missions/goal-missions";
import { loadGoalNext } from "../../../stops/_utils/goal-agenda";
import { type LinkScope } from "../plan-day-context";
import { type Lookup, toPageLink, toPoints } from "./learner-page-link";

const MAX_MISSIONS = 8;

const MISSION_PAGES: Partial<Record<NonNullable<GoalMission["opens"]>["kind"], GoalTutorPage>> = {
  mockChooser: "mockChooser",
  pronunciation: "pronunciation",
};

function toMissionLink({
  mission,
  scope,
}: {
  mission: GoalMission;
  scope: LinkScope;
}): TutorLink | null {
  const { opens } = mission;

  if (mission.status !== "todo" || !opens) {
    return null;
  }

  const page = MISSION_PAGES[opens.kind];
  return page ? toPageLink({ page, scope }) : null;
}

function getMissionTitle({ detail }: GoalMission): string | null {
  return detail?.title ?? detail?.chapterTitle ?? detail?.areaTitle ?? null;
}

/** Reads only a saved day and never creates it. */
export async function lookUpMissions({ goal, scope }: Lookup): Promise<GoalTutorLookUpResult> {
  const what = "missions";

  const now = new Date();
  const date = getActivityDay({ finishedAt: now, goal });

  const [next, progress, day] = await Promise.all([
    loadGoalNext({ goal, now }),
    getUserProgress({ userId: goal.userId }),
    prisma.dailyProgress.findUnique({ where: { userDate: { date, userId: goal.userId } } }),
  ]);

  const missions = next ? await loadGoalMissions({ goal, next, now }) : [];

  if (missions.length === 0) {
    return { status: "notFound", what };
  }

  return {
    brainPower: {
      today: day?.brainPowerEarned ?? 0,
      total: Number(progress?.totalBrainPower ?? 0),
    },
    date: toIsoDate(date),
    missions: missions
      .slice(0, MAX_MISSIONS)
      .map((mission) => ({
        done: mission.done,
        kind: mission.kind,
        link: toMissionLink({ mission, scope }),
        status: mission.status,
        title: getMissionTitle(mission),
        total: mission.total,
      })),
    moreMissions: Math.max(0, missions.length - MAX_MISSIONS),
    status: "found",
    what,
  };
}

function toWeekNumbers(week: WeekNumbers) {
  return {
    averageMinutes: week.averageMinutes,
    daysStudied: week.daysStudied.length,
    minutes: week.minutes,
    questions: week.questions,
  };
}

export async function lookUpWeekly({ goal, scope }: Lookup): Promise<GoalTutorLookUpResult> {
  const what = "weekly";
  // The week its link opens, not the last finished one.
  const weekStart = toIsoDate(getActivityDay({ finishedAt: new Date(), goal }));
  const result = await getWeeklyRecap({ goalId: goal.id, weekStart });

  if (result.status !== "ready") {
    return { status: "notFound", what };
  }

  const { recap } = result;
  const step = recap.turnaround;

  return {
    badges: recap.badges.length,
    biggestStep: step && {
      reason: step.reason,
      rememberedDays: step.rememberedOn.length,
      rightFrom: toPoints(step.from),
      rightTo: toPoints(step.to),
      skill: step.name,
    },
    lastWeek: toWeekNumbers(recap.lastWeek),
    link: toPageLink({ page: "today", scope }),
    next: recap.nextFocus?.title ?? null,
    stagesCompleted: recap.stagesCompleted,
    status: "found",
    week: {
      ...toWeekNumbers(recap.week),
      end: toIsoDate(recap.weekEnd),
      finished: recap.ready,
      start: toIsoDate(recap.weekStart),
    },
    what,
  };
}
