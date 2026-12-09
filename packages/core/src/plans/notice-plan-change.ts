import { type TransactionClient, prisma } from "@zoonk/db";
import "server-only";
import { isJsonObject } from "@zoonk/utils/json";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { isWithinSitting } from "../exams/_utils/exam-sittings";
import { loadGoalDateKind } from "../exams/_utils/goal-date-estimate";
import { loadNoticeDay } from "../exams/_utils/notice-day";
import { getAnswerTimeZone } from "../learner/_utils/owned-goal";
import { unchanged, writeLearnerChange } from "../learner/_utils/write-learner-change";
import { prepareNoticeGraphRepair } from "../library/curriculum/exam-graph-repair";
import { loadLearnerExamCaptionReader } from "../library/exams/words/learner-exam";
import { noticeGraphPayload } from "./_utils/notice-graph-proposal";
import { type PlanContext } from "./_utils/plan-context";
import { endPlanSetupTask, endPlanSetupTaskWith } from "./_utils/plan-setup-tasks";
import { loadPlanAtToken } from "./_utils/plan-token";
import { revalidatePlanTags } from "./_utils/replan";
import { applyNoticeGraph } from "./apply-notice-graph";
import { applyPathEdit } from "./path/edit-path";
import { toIsoDate } from "./path/plan-date";
import { parsePlanSettings, planGraphSchema } from "./path/plan-state";
import { NOTICE_SOURCE } from "./plan-change-contract";
import { withPlanRetry } from "./plan-conflict";
import { type NoticeDay } from "./plan-view-contract";
import { proposePathChange } from "./propose-plan-change";

const NOTICE_GOALS_PAGE = 50;

/** Stored in `reason` when the app words the change itself from its source and operations. */
const APP_SAID_REASON = "";

export type NoticeChangeOutcome = "none" | "proposed";

function findNoticeDay(context: PlanContext): Promise<NoticeDay | null> {
  const { goal, state } = context;

  return loadNoticeDay({
    goal,
    goalDate: state.goal.targetDate,
    noticeDate: state.settings.noticeDate,
    today: toIsoDate(context.today),
  });
}

/** An expected date the plan set, met by a day of its own sitting: the learner has nothing to decide. */
async function isExpectedSittingDay({
  context,
  day,
}: {
  context: PlanContext;
  day: NoticeDay;
}): Promise<boolean> {
  const goalDate = context.state.goal.targetDate;

  if (
    goalDate === null ||
    goalDate !== context.state.settings.noticeDate ||
    !isWithinSitting({ date: day.date, other: goalDate })
  ) {
    return false;
  }

  const { estimated } = await loadGoalDateKind(context.goal);
  return estimated;
}

async function loadNoticeMessage({
  language,
  noticeId,
}: {
  language: string;
  noticeId: string | null;
}): Promise<string> {
  if (!noticeId) {
    return APP_SAID_REASON;
  }

  const notice = await prisma.sourceChangeNotice.findUnique({
    select: { examBlueprint: { select: { id: true, language: true } }, message: true },
    where: { id: noticeId },
  });

  if (!notice?.examBlueprint) {
    return notice?.message ?? APP_SAID_REASON;
  }

  const say = await loadLearnerExamCaptionReader({
    blueprint: notice.examBlueprint,
    language,
    wording: "store",
  });

  return say({ kind: "changeNotice", text: notice.message }) ?? APP_SAID_REASON;
}

type NoticeChangeRequest = {
  extraWrites?: (tx: TransactionClient) => Promise<unknown>;
  goalId: string;
  noticeId?: string | null;
};

async function replaceNoticeProposals({
  context,
  graphOnly,
}: {
  context: PlanContext;
  graphOnly: boolean;
}): Promise<void> {
  const waiting = await prisma.planChange.findMany({
    select: { id: true },
    where: {
      AND: graphOnly ? { payload: noticeGraphPayload } : undefined,
      payload: { equals: NOTICE_SOURCE, path: ["source"] },
      planId: context.plan.id,
      status: "proposed",
    },
  });

  const ids = waiting.map((change) => change.id);

  if (ids.length === 0) {
    return;
  }

  await writeLearnerChange({ userId: context.goal.userId }, async (tx) => {
    const updated = await tx.planChange.updateMany({
      data: { status: "replaced" },
      where: { id: { in: ids }, planId: context.plan.id, status: "proposed" },
    });

    if (updated.count === 0) {
      return unchanged(null);
    }
  });

  revalidatePlanTags(context.goal.userId);
}

async function proposeForGoal({
  extraWrites,
  goalId,
  noticeId = null,
}: NoticeChangeRequest): Promise<NoticeChangeOutcome> {
  const context = await loadPlanAtToken(goalId);

  if (!context || context.goal.status !== "active" || context.state.graph.skills.length === 0) {
    return "none";
  }

  const day = await findNoticeDay(context);

  if (!day) {
    await replaceNoticeProposals({ context, graphOnly: false });
    return "none";
  }

  const kind = "setNoticeDate";
  const operations = [{ estimated: day.estimated, kind, targetDate: day.date }] as const;

  const reason = await loadNoticeMessage({ language: context.goal.language, noticeId });

  if (await isExpectedSittingDay({ context, day })) {
    await applyPathEdit({ context, extraWrites, operations, reason, source: NOTICE_SOURCE });
    return "none";
  }

  const proposed = await proposePathChange({
    extraWrites,
    goalId,
    noticeId,
    operations,
    reason,
    source: NOTICE_SOURCE,
  });

  if (proposed.status === "unchanged" || proposed.status === "notDue") {
    await replaceNoticeProposals({ context, graphOnly: true });
  }

  return proposed.status === "proposed" ? "proposed" : "none";
}

async function loadWaitingNoticeGraph(goalId: string) {
  const waiting = await prisma.planChange.findFirst({
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: { payload: true, plan: { select: { goal: { select: { examBlueprintId: true } } } } },
    where: {
      AND: { payload: noticeGraphPayload },
      payload: { equals: NOTICE_SOURCE, path: ["source"] },
      plan: { goalId },
      status: "proposed",
    },
  });

  if (!waiting) {
    return null;
  }

  const { payload, plan } = waiting;
  const graph = isJsonObject(payload) ? planGraphSchema.safeParse(payload.noticeGraph).data : null;

  return { blueprintId: plan.goal.examBlueprintId, graph };
}

export async function proposeNoticeChange(
  request: NoticeChangeRequest,
): Promise<NoticeChangeOutcome> {
  const waiting = await loadWaitingNoticeGraph(request.goalId);

  if (waiting?.blueprintId && waiting.graph?.skills.length) {
    await applyNoticeGraph({
      blueprintId: waiting.blueprintId,
      goalId: request.goalId,
      graph: waiting.graph,
      legacy: true,
    });
  }

  return withPlanRetry(() => proposeForGoal(request));
}

/**
 * Whether the notice owes the plan a day it never asked about, read without loading the plan, so a
 * daily repair with nothing to ask stays cheap.
 */
async function isNoticeDayOwed(goalId: string): Promise<boolean> {
  const [goal, waiting] = await Promise.all([
    prisma.goal.findUnique({
      select: {
        details: true,
        examBlueprintId: true,
        id: true,
        kind: true,
        plan: { select: { settings: true } },
        targetDate: true,
        timezone: true,
      },
      where: { id: goalId },
    }),
    prisma.planChange.findFirst({
      select: { id: true },
      where: {
        payload: { equals: NOTICE_SOURCE, path: ["source"] },
        plan: { goalId },
        status: "proposed",
      },
    }),
  ]);

  if (!goal?.plan || waiting) {
    return false;
  }

  const today = getDateInTimeZone({ date: new Date(), timeZone: getAnswerTimeZone({ goal }) });

  const day = await loadNoticeDay({
    goal,
    goalDate: goal.targetDate ? toIsoDate(goal.targetDate) : null,
    noticeDate: parsePlanSettings(goal.plan.settings).noticeDate,
    today: toIsoDate(today),
  });

  return day !== null;
}

export async function repairNoticePlan({
  blueprintId,
  droppedSkillIds,
  goalId,
  movesExamDays,
  noticeId,
}: Pick<NoticeChangeRequest, "goalId" | "noticeId"> & {
  blueprintId: string;
  droppedSkillIds?: readonly string[];
  movesExamDays: boolean;
}): Promise<void> {
  const waiting = await loadWaitingNoticeGraph(goalId);

  const graph =
    waiting?.blueprintId === blueprintId && waiting.graph?.skills.length
      ? waiting.graph
      : undefined;

  const goal = await prisma.goal.findUnique({ select: { language: true }, where: { id: goalId } });

  // Read per plan, so a step retried after another fix changed the shared graph starts from it.
  const notice =
    goal &&
    (await prepareNoticeGraphRepair({ examBlueprintId: blueprintId, language: goal.language }));

  if (!notice) {
    return;
  }

  await applyNoticeGraph({
    blueprintId,
    droppedSkillIds,
    goalId,
    graph,
    legacy: Boolean(graph),
    notice,
  });

  // A day a failed run never asked about reaches the plan on the next repair, not only when the
  // days move again.
  if (movesExamDays || waiting || (await isNoticeDayOwed(goalId))) {
    await proposeForGoal({ goalId, noticeId });
  }
}

export async function askAboutNoticeDay(goalId: string): Promise<void> {
  const task = { goalId, task: "notice" as const };
  const outcome = await proposeNoticeChange({ extraWrites: endPlanSetupTaskWith(task), goalId });

  if (outcome === "none") {
    await endPlanSetupTask(task);
  }
}

/** Workflow bridge for the workflows that read notices. */
export async function listNoticeGoals({
  after,
  examBlueprintId,
  exceptGoalId,
}: {
  after: string | null;
  examBlueprintId: string;
  exceptGoalId: string | null;
}): Promise<{ goalIds: string[]; next: string | null }> {
  const goals = await prisma.goal.findMany({
    orderBy: { id: "asc" },
    select: { id: true },
    take: NOTICE_GOALS_PAGE,
    where: {
      examBlueprintId,
      kind: "exam",
      plan: { isNot: null },
      status: "active",
      ...(after || exceptGoalId
        ? {
            id: { ...(after ? { gt: after } : {}), ...(exceptGoalId ? { not: exceptGoalId } : {}) },
          }
        : {}),
    },
  });

  const goalIds = goals.map((goal) => goal.id);

  return { goalIds, next: goalIds.length === NOTICE_GOALS_PAGE ? (goalIds.at(-1) ?? null) : null };
}

export async function listNoticeRepairBlueprints(after: string | null): Promise<string[]> {
  const rows = await prisma.examBlueprint.findMany({
    orderBy: { id: "asc" },
    select: { id: true },
    take: NOTICE_GOALS_PAGE,
    where: {
      ...(after && { id: { gt: after } }),
      OR: [
        { skillGraphs: { some: {} } },
        { goals: { some: { kind: "exam", plan: { isNot: null }, status: "active" } } },
      ],
    },
  });

  return rows.map((row) => row.id);
}
