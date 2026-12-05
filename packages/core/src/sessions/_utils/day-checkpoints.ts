import { type ChallengeReachItem } from "../../checkpoints/_utils/challenge-reach";
import { loadSessionBosses } from "../../checkpoints/_utils/load-boss";
import { loadSessionWeeklyChallenge } from "../../checkpoints/_utils/load-weekly-challenge";
import { loadSessionWeeklyConversation } from "../../checkpoints/_utils/weekly-conversation";
import { getMockPaperSkillIds } from "../../exams/mocks/_utils/plan-weekly-mock";
import { loadPlannedUnitCalls } from "../../language/conversations/_utils/planned-unit-calls";
import { parsePlanSettings } from "../../plans/planner/plan-state";
import { type PlannedCheckpoint } from "../session-builder";
import { type loadDayPlan } from "./day-plan";
import { getLeadingChallenges } from "./day-stretch";
import { type SessionDayContext } from "./session-placement";

type DayBosses = Awaited<ReturnType<typeof loadSessionBosses>>;

/** Locked challenges must not reserve questions away from the free learner's review and practice. */
export async function loadDayBosses({
  ahead,
  context: { goal, localDate, readSubscription, userId },
  plan,
}: {
  ahead: ReadonlySet<string>;
  context: SessionDayContext;
  plan: Awaited<ReturnType<typeof loadDayPlan>>;
}): Promise<DayBosses> {
  return loadSessionBosses({
    ahead,
    examBlueprintId: goal.examBlueprintId,
    goal,
    graphSkills: plan.graph.skills,
    itemSkillIds: plan.itemSkillIds,
    items: plan.items,
    listeningSkillIds: plan.listeningSkillIds,
    paceFactor: parsePlanSettings(plan.settings).pace?.factor,
    phases: plan.phases,
    readSubscription,
    skills: plan.skills,
    today: localDate,
    userId,
  });
}

export async function loadDayWeeklyActivities({
  context,
  includesMockExams,
  plan,
}: {
  context: SessionDayContext & {
    selection?: { state: { settings: ReturnType<typeof parsePlanSettings> } };
  };
  includesMockExams: boolean;
  plan: Awaited<ReturnType<typeof loadDayPlan>>;
}) {
  const { goal, localDate, now, userId } = context;

  const [weekly, conversation] = await Promise.all([
    loadSessionWeeklyChallenge({
      goal,
      includesMockExams,
      items: plan.items,
      mockFunding: context.selection?.state.settings.mockFunding,
      mockSkillIds: getMockPaperSkillIds({
        graph: plan.graph,
        skillIds: plan.goalPlan.skills.map((skill) => skill.id),
      }),
      now,
      readSubscription: context.readSubscription,
      skillIds: plan.textSkillIds,
      structure: plan.structure,
      today: localDate,
      userId,
    }),
    loadSessionWeeklyConversation({
      goal,
      items: plan.items,
      readSubscription: context.readSubscription,
      today: localDate,
      userId,
    }),
  ]);

  const checkpoint =
    conversation && weekly.checkpoint?.weeklyActivity === "trickster" ? null : weekly.checkpoint;

  const calls = await loadPlannedUnitCalls({
    context,
    items: plan.items,
    weekly: conversation ?? (checkpoint?.call ? checkpoint : null),
  });

  return {
    ...weekly,
    checkpoint: checkpoint?.call ? calls.weekly : checkpoint,
    conversation: conversation ? calls.weekly : null,
    unitCall: calls.unitCall,
  };
}

/** Mocks may share a funded day with bosses; weekly mixed challenges wait for a boss-free day. */
export function listDayCheckpoints({
  boss,
  items = [],
  weekly,
}: {
  boss: Pick<DayBosses, "checkpoints">;
  items?: readonly ChallengeReachItem[];
  weekly: {
    checkpoint: PlannedCheckpoint | null;
    conversation?: PlannedCheckpoint | null;
    unitCall?: PlannedCheckpoint | null;
  };
}): PlannedCheckpoint[] {
  const { checkpoint: week } = weekly;

  const fights = boss.checkpoints;
  const calendar = weekly.conversation ? [weekly.conversation] : [];

  const mayHoldWeeklyFight = week?.weeklyActivity
    ? fights.length === 0
    : getLeadingChallenges({ checkpoints: fights, items }).length === 0;

  return [
    ...fights,
    ...calendar,
    ...(weekly.unitCall ? [weekly.unitCall] : []),
    ...(week && (week.mock || mayHoldWeeklyFight) ? [week] : []),
  ];
}
