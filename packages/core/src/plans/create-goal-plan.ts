import "server-only";
import { type Goal, type PlanSetupTask, type TransactionClient, prisma } from "@zoonk/db";
import { type AnalyticsPlatform } from "../analytics/shared-properties";
import { verifyGoalRebuild } from "../goals/_utils/verify-goal-rebuild";
import { unpinnedCourseSourceId } from "../goals/course-start-details";
import { type GoalRebuildFollowUp } from "../goals/goal-rebuild-follow-up";
import { type AudienceOpening } from "../library/curriculum/opening-graph";
import { type PlanContext } from "./_utils/plan-context";
import { getExamTarget } from "./_utils/plan-exam-target";
import { loadPlanAtToken } from "./_utils/plan-token";
import { savePlanPrimaryCourse } from "./_utils/save-plan-primary-course";
import { trackPlanCreated } from "./_utils/track-plan-created";
import { checkNoticeLanding, getNoticeWaitEnd } from "./notice-wait";
import { commitPath } from "./path/commit-path";
import { computePath } from "./path/compute-path";
import { followNoticeGraph } from "./path/follow-notice-graph";
import { listListeningPastBasicsAreas } from "./path/listening-starts";
import { isPathLesson } from "./path/path-progress";
import { toIsoDate } from "./path/plan-date";
import { type PlanGraph, planGraphSchema } from "./path/plan-state";
import { withPlanRetry } from "./plan-conflict";
import { listPlanSetupTasks } from "./plan-setup";
import { refreshGoalPath } from "./refresh-goal-path";

type Provenance = { generatedAt: Date; model: string; promptVersion: string; runId: string };

export type GoalPlanCreation = {
  setupTasks: PlanSetupTask[];
  status: "created" | "notFound" | "unchanged";
};

async function keepKnownSkills({
  editionCandidate: _previous,
  ...graph
}: PlanGraph): Promise<PlanGraph> {
  const known = await prisma.skill.findMany({
    select: { id: true },
    where: { id: { in: graph.skills.map((skill) => skill.skillId) } },
  });

  const ids = new Set(known.map((skill) => skill.id));
  return { ...graph, skills: graph.skills.filter((skill) => ids.has(skill.skillId)) };
}

type GraphPlanning = {
  droppedNoticeSkillIds: readonly string[];
  membersMark: { membersCheckedAt?: Date | null };
  primaryCourseId?: string;
  followUp?: GoalRebuildFollowUp;
  followNotice: boolean;
  goalId: string;
  graph: PlanGraph;
  linkedAudience?: Goal["audience"];
  provenance: Provenance | null;
  replacementOpening?: AudienceOpening;
  waitsForNotice: boolean;
};

async function prepareGoalLayout({
  context,
  primaryCourseId,
  replacementOpening,
  state,
}: Pick<GraphPlanning, "primaryCourseId" | "replacementOpening"> & {
  context: PlanContext;
  state: PlanContext["state"];
}) {
  const computed = await computePath({ context, state });

  return {
    computed,
    same:
      !replacementOpening &&
      (!primaryCourseId || primaryCourseId === context.goal.primaryCourseId) &&
      computed.inputsKey === context.plan.inputsKey,
  };
}

async function planFromGraph({
  droppedNoticeSkillIds,
  followUp,
  membersMark,
  primaryCourseId,
  followNotice,
  goalId,
  graph,
  linkedAudience,
  provenance,
  replacementOpening,
  waitsForNotice,
}: GraphPlanning) {
  const context = await loadPlanAtToken(goalId);

  if (!context) {
    return null;
  }

  const { goal } = context;
  const isFirst = context.state.graph.skills.length === 0;

  const [target, skills] = await Promise.all([
    getExamTarget({
      followNotice,
      goal,
      noticeDate: context.state.settings.noticeDate,
      today: toIsoDate(context.today),
    }),
    keepKnownSkills(graph),
  ]);

  const firstCoursePlan =
    isFirst || (graph.editionCandidate && context.state.graph.editionCandidate);

  const reading = followNotice
    ? followNoticeGraph({
        askedExtras: context.state.settings.extras,
        current: context.state.graph,
        droppedIds: new Set(droppedNoticeSkillIds),
        graph: skills,
      })
    : skills;

  const pastBasics = isFirst ? await listListeningPastBasicsAreas({ goal, graph: reading }) : [];
  const { settings } = context.state;

  const state = {
    goal: { ...context.state.goal, targetDate: target.targetDate },
    graph:
      firstCoursePlan && !followUp && unpinnedCourseSourceId(goal)
        ? { ...reading, editionCandidate: true }
        : reading,
    settings: {
      ...settings,
      noticeDate: target.noticeDate,
      pastBasicsAreas: [...new Set([...settings.pastBasicsAreas, ...pastBasics])],
    },
  };

  const layout = await prepareGoalLayout({ context, primaryCourseId, replacementOpening, state });

  if (!isFirst && layout.same) {
    await prisma.plan.updateMany({
      data: membersMark,
      where: { id: context.plan.id, version: context.plan.version },
    });

    return { computed: layout.computed, goal, isFirst, status: "unchanged" as const };
  }

  const setupTasks: PlanSetupTask[] = isFirst
    ? ["placement", ...(target.asksNotice ? (["notice"] as const) : [])]
    : [];

  const plan = {
    ...provenance,
    ...membersMark,
    ...(isFirst ? { setupTasks } : {}),
    ...(isFirst && waitsForNotice ? { noticeWaitUntil: getNoticeWaitEnd(new Date()) } : {}),
  };

  const extraWrites = async (tx: TransactionClient) => {
    await verifyGoalRebuild({ followUp, goalId, opening: replacementOpening, tx });

    await savePlanPrimaryCourse({
      goal,
      graph: layout.computed.state.graph,
      isFirst,
      linkedAudience: layout.computed.state.graph.skills.length > 0 ? linkedAudience : undefined,
      primaryCourseId,
      replacementOpening,
      tx,
    });

    if (followNotice) {
      await checkNoticeLanding(tx, context.plan.id);
    }

    if (Object.keys(plan).length > 0) {
      await tx.plan.update({ data: plan, where: { id: context.plan.id } });
    }
  };

  await commitPath({ computed: layout.computed, context, extraWrites });

  return { computed: layout.computed, goal, isFirst, status: "created" as const };
}

/**
 * Throws a plan conflict (`isPlanConflictError`) when other writes keep landing while it plans, for
 * the caller to try again later. Applies none of a new plan's setup: it returns the tasks still owed,
 * also when the plan was already built, for the goal's run to apply.
 */
async function hasEarlierFinish(goalId: string): Promise<boolean> {
  const finished = await prisma.planItem.findFirst({
    select: { id: true },
    where: { kind: "lesson", plan: { goalId }, status: "done" },
  });

  return finished !== null;
}

export async function createGoalPath({
  droppedNoticeSkillIds = [],
  followUp,
  membersCheckedAt,
  primaryCourseId,
  followNotice = false,
  fromPlanLink,
  goalId,
  graph,
  platform,
  provenance = null,
  replacementOpening,
  waitsForNotice = false,
}: {
  droppedNoticeSkillIds?: readonly string[];
  /**
   * The notice was read before the learner saw the plan, so a date taken from it follows its new
   * day.
   */
  followNotice?: boolean;
  followUp?: GoalRebuildFollowUp;
  /** Null leaves the graph's member check owed to the daily sweep; omitted keeps the plan's mark. */
  membersCheckedAt?: Date | null;
  primaryCourseId?: string;
  fromPlanLink?: { audience: Goal["audience"] };
  goalId: string;
  graph: PlanGraph;
  platform?: AnalyticsPlatform | null;
  provenance?: Provenance | null;
  replacementOpening?: AudienceOpening;
  /**
   * Built before research read the exam's notice: the new plan reads as waiting for that reading
   * from the write that makes it ready, so no reveal shows it first.
   */
  waitsForNotice?: boolean;
}): Promise<GoalPlanCreation> {
  const goal = await prisma.goal.findUnique({ select: { id: true }, where: { id: goalId } });

  if (!goal) {
    return { setupTasks: [], status: "notFound" };
  }

  // Not an upsert: Prisma's upsert reads first, so a concurrent run's insert would fail it.
  await prisma.plan.createMany({ data: [{ goalId }], skipDuplicates: true });

  const built = await withPlanRetry(() =>
    planFromGraph({
      droppedNoticeSkillIds,
      followNotice,
      followUp,
      goalId,
      graph: planGraphSchema.parse(graph),
      linkedAudience: fromPlanLink?.audience,
      membersMark: membersCheckedAt === undefined ? {} : { membersCheckedAt },
      primaryCourseId,
      provenance,
      replacementOpening,
      waitsForNotice,
    }),
  );

  if (!built) {
    return { setupTasks: [], status: "notFound" };
  }

  const final = built.computed;

  if (built.status === "created" && built.isFirst && (await hasEarlierFinish(goalId))) {
    // Saving marks lessons finished before the plan existed; the path then goes on with their chapter.
    await refreshGoalPath({ goalId });
  }

  if (built.status === "created" && built.isFirst) {
    await trackPlanCreated({
      estimateHours: null,
      fromPlanLink: fromPlanLink !== undefined,
      goal: built.goal,
      lessons: final.built.items
        .filter(isPathLesson)
        .reduce((total, item) => total + (item.lessons ?? 1), 0),
      phases: final.built.phases.length,
      platform,
    });
  }

  const setupTasks = await listPlanSetupTasks(goalId);

  return { setupTasks, status: built.status };
}
