import "server-only";
import { type Goal, type PlanSetupTask, type TransactionClient, prisma } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { type AnalyticsPlatform } from "../analytics/shared-properties";
import { verifyGoalRebuild } from "../goals/_utils/verify-goal-rebuild";
import { unpinnedCourseSourceId } from "../goals/course-start-details";
import { type GoalRebuildFollowUp } from "../goals/goal-rebuild-follow-up";
import { type AudienceOpening } from "../library/curriculum/opening-graph";
import { getAnsweredQuestions } from "../view-models/onboarding/onboarding-steps";
import { commitPlan } from "./_utils/commit-plan";
import { type PlanContext } from "./_utils/plan-context";
import { getExamTarget } from "./_utils/plan-exam-target";
import { loadPlanAtToken } from "./_utils/plan-token";
import { isPlanUnchanged } from "./_utils/plan-unchanged";
import { ensureQuickBaseLessons, hasQuickBases } from "./_utils/quick-bases";
import { planOnRecommendedBases } from "./_utils/recommended-bases";
import { type ComputedPlan, computePlan } from "./_utils/replan";
import { savePlanPrimaryCourse } from "./_utils/save-plan-primary-course";
import { trackPlanCreated } from "./_utils/track-plan-created";
import { checkNoticeLanding, getNoticeWaitEnd } from "./notice-wait";
import { commitPath } from "./path/commit-path";
import { computePath } from "./path/compute-path";
import { isPathLesson } from "./path/path-progress";
import { withPlanRetry } from "./plan-conflict";
import { listPlanSetupTasks } from "./plan-setup";
import { followNoticeGraph } from "./planner/follow-notice-graph";
import { toIsoDate } from "./planner/plan-calendar";
import { type PlanGraph, parsePlanSettings, planGraphSchema } from "./planner/plan-state";

const MINUTES_PER_HOUR = 60;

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
  ordered?: boolean;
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
  isFirst,
  ordered,
  primaryCourseId,
  replacementOpening,
  state,
}: Pick<GraphPlanning, "primaryCourseId" | "replacementOpening"> & {
  context: PlanContext;
  isFirst: boolean;
  ordered: boolean;
  state: PlanContext["state"];
}) {
  if (ordered) {
    const computed = await computePath({ context, state });

    return {
      commit: (extraWrites: (tx: TransactionClient) => Promise<void>) =>
        commitPath({ computed, context, extraWrites }),
      computed,
      same:
        !replacementOpening &&
        (!primaryCourseId || primaryCourseId === context.goal.primaryCourseId) &&
        computed.inputsKey === context.plan.inputsKey,
    };
  }

  const planned = await computePlan({ context, mode: "forced", state });
  const computed = isFirst ? await planOnRecommendedBases({ computed: planned, context }) : planned;

  return {
    commit: (extraWrites: (tx: TransactionClient) => Promise<void>) =>
      commitPlan({ change: null, computed, context, extraWrites }),
    computed,
    same:
      !replacementOpening &&
      (!primaryCourseId || primaryCourseId === context.goal.primaryCourseId) &&
      isPlanUnchanged({ computed, context }),
  };
}

async function planFromGraph({
  droppedNoticeSkillIds,
  followUp,
  membersMark,
  ordered = false,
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

  const state = {
    goal: { ...context.state.goal, targetDate: target.targetDate },
    graph:
      firstCoursePlan && !followUp && unpinnedCourseSourceId(goal)
        ? { ...reading, editionCandidate: true }
        : reading,
    settings: { ...context.state.settings, noticeDate: target.noticeDate },
  };

  const layout = await prepareGoalLayout({
    context,
    isFirst,
    ordered,
    primaryCourseId,
    replacementOpening,
    state,
  });

  if (!isFirst && layout.same) {
    await prisma.plan.updateMany({
      data: membersMark,
      where: { id: context.plan.id, version: context.plan.version },
    });

    return { computed: layout.computed, goal, isFirst, status: "unchanged" as const };
  }

  const answered = getAnsweredQuestions(isJsonObject(goal.details) ? goal.details : {});

  const setupTasks: PlanSetupTask[] = isFirst
    ? [
        "placement",
        ...(ordered || answered.includes("schedule") ? [] : (["routine"] as const)),
        ...(target.asksNotice ? (["notice"] as const) : []),
      ]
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

  await layout.commit(extraWrites);

  return { computed: layout.computed, goal, isFirst, status: "created" as const };
}

function hasFinishedLessons(context: PlanContext): boolean {
  return context.items.some((item) => item.kind === "lesson" && item.status === "done");
}

async function planAgainFromSaved(goalId: string): Promise<ComputedPlan | null> {
  const saved = await prisma.plan.findUnique({ select: { settings: true }, where: { goalId } });
  const settings = parsePlanSettings(saved?.settings);

  if (hasQuickBases(settings)) {
    await ensureQuickBaseLessons(settings);
  }

  return withPlanRetry(async () => {
    const context = await loadPlanAtToken(goalId);

    if (!(context && (hasQuickBases(context.state.settings) || hasFinishedLessons(context)))) {
      return null;
    }

    const computed = await computePlan({ context, mode: "forced" });

    if (isPlanUnchanged({ computed, context })) {
      return null;
    }

    await commitPlan({ change: null, computed, context });
    return computed;
  });
}

/**
 * Throws a plan conflict (`isPlanConflictError`) when other writes keep landing while it plans, for
 * the caller to try again later. Applies none of a new plan's setup: it returns the tasks still owed,
 * also when the plan was already built, for the goal's run to apply.
 */
async function createGoalPlanLayout({
  droppedNoticeSkillIds = [],
  followUp,
  membersCheckedAt,
  primaryCourseId,
  followNotice = false,
  fromPlanLink,
  goalId,
  graph,
  ordered = false,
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
  ordered?: boolean;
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
      ordered,
      primaryCourseId,
      provenance,
      replacementOpening,
      waitsForNotice,
    }),
  );

  if (!built) {
    return { setupTasks: [], status: "notFound" };
  }

  const settled = ordered ? null : await planAgainFromSaved(goalId);

  const final = settled ?? built.computed;

  if (built.status === "created" && built.isFirst) {
    await trackPlanCreated({
      ...("estimate" in final.built
        ? { estimateHours: final.built.estimate.totalMinutes / MINUTES_PER_HOUR }
        : {
            estimateHours: null,
            lessons: final.built.items
              .filter(isPathLesson)
              .reduce((total, item) => total + (item.lessons ?? 1), 0),
          }),
      fromPlanLink: fromPlanLink !== undefined,
      goal: built.goal,
      phases: final.built.phases.length,
      platform,
    });
  }

  const setupTasks = await listPlanSetupTasks(goalId);

  return {
    setupTasks: ordered ? setupTasks.filter((task) => task !== "routine") : setupTasks,
    status: built.status === "created" || settled ? "created" : "unchanged",
  };
}

type CreatePlanInput = Omit<Parameters<typeof createGoalPlanLayout>[0], "ordered">;

export function createGoalPlan(input: CreatePlanInput) {
  return createGoalPlanLayout(input);
}

export function createGoalPath(input: CreatePlanInput) {
  return createGoalPlanLayout({ ...input, ordered: true });
}
