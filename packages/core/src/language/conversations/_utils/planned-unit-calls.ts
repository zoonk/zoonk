import "server-only";
import { type Goal, prisma } from "@zoonk/db";
import { type CefrLevel } from "@zoonk/utils/cefr";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { arePhaseChallengesRequired } from "../../../checkpoints/_utils/phase-challenge-access";
import { getCallTimeLeft } from "../../../entitlements/_utils/evaluate-usage";
import { countUsage, getUsageCounts } from "../../../entitlements/_utils/usage-counts";
import { readUsageTotals } from "../../../learner/facts/usage-totals";
import { readUnitCallFact } from "../../../plans/_utils/selected-item-contract";
import { getItemKey } from "../../../plans/planner/plan-items";
import { type SessionDayContext } from "../../../sessions/_utils/session-placement";
import { type SessionPlanItem } from "../../../sessions/_utils/session-plan-item";
import { readBlockPayload } from "../../../sessions/block-payload";
import { type PlannedCheckpoint } from "../../../sessions/session-builder";
import { readGoalDetails } from "../../_utils/language-goal";
import { readLanguageFocus } from "../../aims/language-focus";
import { loadDoneUnitIds } from "../../units/can-do-events";
import {
  type LanguageUnit,
  findCurrentUnit,
  isUnitFinished,
  loadLanguageUnits,
} from "../../units/language-units";
import { type ConversationScenario } from "../conversation-contract";
import { CHECKPOINT_CALL_BLOCK_MINUTES } from "../conversation-rules";
import { getSpeakingLevel } from "./conversation-goal";
import { findUnitScenario, getScenarioRegion } from "./conversation-scenario";

const RECENT_DAYS = 14;
const RECENT_MS = RECENT_DAYS * MS_PER_DAY;

export function isConversationGoal(goal: Pick<Goal, "details" | "kind">): boolean {
  return goal.kind === "language" && readLanguageFocus(readGoalDetails(goal)) === "conversation";
}

function finishedAt(unit: LanguageUnit): number {
  return Math.max(0, ...unit.lessons.map((lesson) => lesson.completedAt?.getTime() ?? 0));
}

function chooseWeeklyUnit({
  called,
  finished,
  recentCutoff,
  skipped,
}: {
  called: ReadonlyMap<string, number>;
  finished: readonly LanguageUnit[];
  recentCutoff: number;
  skipped: ReadonlySet<string>;
}): LanguageUnit | undefined {
  const lastCalled = (id: string) => called.get(id) ?? 0;

  return finished
    .filter(({ chapterId }) => lastCalled(chapterId) < recentCutoff && !skipped.has(chapterId))
    .toSorted(
      (a, b) =>
        lastCalled(a.chapterId) - lastCalled(b.chapterId) ||
        finishedAt(b) - finishedAt(a) ||
        b.position - a.position,
    )[0];
}

async function readCallHistory({ goal, now }: { goal: Goal; now: Date }) {
  const recentCutoff = new Date(now.getTime() - RECENT_MS);

  const [calls, skips] = await Promise.all([
    prisma.languageConversation.groupBy({
      _max: { startedAt: true },
      by: ["chapterId"],
      where: { chapterId: { not: null }, startedAt: { not: null }, userId: goal.userId },
    }),
    prisma.studySessionBlock.findMany({
      select: { payload: true },
      where: {
        kind: "checkpoint",
        session: { goalId: goal.id, userId: goal.userId },
        status: "skipped",
        updatedAt: { gte: recentCutoff },
      },
    }),
  ]);

  return {
    called: new Map(
      calls.flatMap(({ chapterId, _max }) =>
        chapterId && _max.startedAt ? [[chapterId, _max.startedAt.getTime()] as const] : [],
      ),
    ),
    recentCutoff: recentCutoff.getTime(),
    skipped: new Set(
      skips.flatMap((block) => {
        const { checkpoint, skippedAt } = readBlockPayload(block);

        const chapterId = checkpoint?.unitCall?.chapterId ?? checkpoint?.chapterId;

        return chapterId && skippedAt && Date.parse(skippedAt) >= recentCutoff.getTime()
          ? [chapterId]
          : [];
      }),
    ),
  };
}

function findDueUnitCall({
  called,
  finished,
  items,
  recentCutoff,
  weeklyChapterId,
}: {
  called: ReadonlyMap<string, number>;
  finished: readonly LanguageUnit[];
  items: readonly SessionPlanItem[];
  recentCutoff: number;
  weeklyChapterId: string | undefined;
}) {
  const byChapter = new Map(
    items.flatMap((item) => {
      const fact = readUnitCallFact(item.facts);

      return item.chapterId && item.status === "todo" && fact
        ? [[item.chapterId, { ...fact, item }] as const]
        : [];
    }),
  );

  return finished
    .toSorted((a, b) => finishedAt(b) - finishedAt(a) || b.position - a.position)
    .filter((unit) => {
      const { chapterId } = unit;
      const lastCalled = called.get(chapterId) ?? 0;
      const finishedCutoff = finishedAt(unit) - RECENT_MS;

      return (
        chapterId !== weeklyChapterId &&
        lastCalled < Math.min(recentCutoff, finishedCutoff > 0 ? finishedCutoff : recentCutoff)
      );
    })
    .flatMap(({ chapterId }) => {
      const call = byChapter.get(chapterId);
      return call ? [{ ...call, chapterId }] : [];
    })[0];
}

export async function loadPlannedUnitCalls({
  context,
  items,
  weekly,
}: {
  context: SessionDayContext;
  items: readonly SessionPlanItem[];
  weekly: PlannedCheckpoint | null;
}): Promise<{ unitCall: PlannedCheckpoint | null; weekly: PlannedCheckpoint | null }> {
  const { goal, now, readSubscription, userId } = context;
  const { targetLanguage } = goal;

  if (!targetLanguage || !isConversationGoal(goal)) {
    return { unitCall: null, weekly };
  }

  const hasPlannedCall = items.some(
    (item) => item.kind === "checkpoint" && item.status === "todo" && readUnitCallFact(item.facts),
  );

  if (!weekly && !hasPlannedCall) {
    return { unitCall: null, weekly };
  }

  const [units, history, plus] = await Promise.all([
    loadLanguageUnits(goal),
    readCallHistory({ goal, now }),
    weekly ? true : arePhaseChallengesRequired({ goalKind: goal.kind, readSubscription, userId }),
  ]);

  if (!plus) {
    return { unitCall: null, weekly };
  }

  const finished = units.filter((unit) => isUnitFinished(unit));

  const weeklyUnit = weekly
    ? (chooseWeeklyUnit({ ...history, finished }) ??
      findCurrentUnit({ doneIds: await loadDoneUnitIds({ units, userId }), units }))
    : null;

  const due = findDueUnitCall({
    ...history,
    finished,
    items,
    weeklyChapterId: weeklyUnit?.chapterId,
  });

  if (!weeklyUnit && !due) {
    return { unitCall: null, weekly };
  }

  const region = getScenarioRegion(goal);
  const level = await getSpeakingLevel({ goal, targetLanguage, userId });

  const frozenWeekly =
    weekly && weeklyUnit
      ? { ...weekly, callLevel: level, callRegion: region, chapterId: weeklyUnit.chapterId }
      : weekly;

  if (!due || !(await canFundUnitCall({ context, minutes: due.minutes }))) {
    return { unitCall: null, weekly: frozenWeekly };
  }

  const scenario = await findUnitScenario({
    chapterId: due.chapterId,
    level,
    targetRegion: region,
  });

  return { unitCall: buildUnitCall({ due, level, region, scenario }), weekly: frozenWeekly };
}

async function canFundUnitCall({
  context,
  minutes,
}: {
  context: SessionDayContext;
  minutes: number;
}) {
  const { now, readSubscription, userId } = context;
  const kind = "conversation";

  const usage = readSubscription
    ? getUsageCounts(await readUsageTotals(userId), kind)
    : await countUsage({ client: prisma, kind, now, userId });

  const left = getCallTimeLeft({
    kind,
    tier: "plus",
    usedLast30Days: usage.secondsLast30Days,
    usedToday: usage.secondsToday,
  });

  return Boolean(left && left.seconds >= minutes * 60);
}

function buildUnitCall({
  due,
  level,
  region,
  scenario,
}: {
  due: NonNullable<ReturnType<typeof findDueUnitCall>>;
  level: CefrLevel;
  region: string;
  scenario: ConversationScenario | null;
}): PlannedCheckpoint {
  return {
    call: true,
    callLevel: level,
    callRegion: region,
    itemIds: [],
    kind: "weekly",
    minutes: CHECKPOINT_CALL_BLOCK_MINUTES,
    mock: false,
    passMark: 0,
    phase: null,
    planItemId: due.item.id,
    planItemKey: due.item.key ?? getItemKey(due.item),
    rematch: false,
    skillIds: [],
    timeLimitMinutes: null,
    title: due.item.titleSnapshot,
    unitCall: {
      chapterId: due.chapterId,
      minutes: due.minutes,
      ...(scenario && { characterName: scenario.character.name, scenarioTitle: scenario.title }),
    },
  };
}
