import { type PlanItem, prisma } from "@zoonk/db";
import "server-only";
import { DAYS_PER_WEEK } from "@zoonk/utils/date";
import { isUuid } from "@zoonk/utils/uuid";
import { parsePlanChangePayload } from "../../plans/_utils/plan-change-payload";
import { readUnitCallFact } from "../../plans/_utils/unit-call-fact";
import { changeGoalPlan } from "../../plans/change-goal-plan";
import {
  addDays,
  fromIsoDate,
  getWeekdayMinutes,
  toIsoDate,
} from "../../plans/planner/plan-calendar";
import { type PlanEffect } from "../../plans/planner/plan-effect";
import { type PlanChangeRefusal } from "../../plans/planner/plan-operations";
import { parsePlanGraph, parsePlanSettings } from "../../plans/planner/plan-state";
import { isWeeklyMoveDateAllowed } from "../../plans/planner/weekly-move-date";
import { type StudySessionTimeZoneInput } from "../../sessions/contract";
import { type ChallengeStatus } from "../challenge-contract";
import { isWeeklyChallengeItem } from "./load-weekly-challenge";
import { canMoveChallengeBlock } from "./movable-challenge-block";
import { type ChallengeBlock, type OwnedChallenge } from "./owned-challenge";

const MONDAY = 1;

export type ChallengeMove = {
  changeId: string | null;
  date: string;
  effect: PlanEffect | null;
  planItemId: string | null;
};

export type ApplyChallengeMoveResult =
  | { move: ChallengeMove; status: "moved" }
  | PlanChangeRefusal
  | { status: "conflict" | "notFound" | "unauthorized" };

function getNextMonday(date: Date): Date {
  const days = (MONDAY - date.getUTCDay() + DAYS_PER_WEEK) % DAYS_PER_WEEK || DAYS_PER_WEEK;
  return addDays(date, days);
}

export type ChallengeMoveRules = {
  heldDays: string[];
  mondayOpen: boolean;
  movedTo: string[];
  planned: boolean;
  targetDate: Date | null;
};

export async function loadChallengeMoveRules(goalId: string): Promise<ChallengeMoveRules> {
  const plan = await prisma.plan.findUnique({
    select: {
      goal: { select: { dailyMinutes: true, targetDate: true } },
      graph: true,
      items: {
        select: { facts: true, scheduledFor: true },
        where: {
          kind: { in: ["checkpoint", "mock"] },
          scheduledFor: { not: null },
          status: "todo",
        },
      },
      settings: true,
    },
    where: { goalId },
  });

  const settings = parsePlanSettings(plan?.settings);

  return {
    heldDays: (plan?.items ?? []).flatMap((item) =>
      item.scheduledFor && !readUnitCallFact(item.facts) ? [toIsoDate(item.scheduledFor)] : [],
    ),
    mondayOpen:
      getWeekdayMinutes({
        calendar: {
          dailyMinutes: plan?.goal.dailyMinutes ?? 0,
          weekdayMinutes: settings.weekdayMinutes,
        },
        weekday: MONDAY,
      }) > 0,
    movedTo: settings.movedEvents.map((move) => move.to),
    planned: parsePlanGraph(plan?.graph).skills.length > 0,
    targetDate: plan?.goal.targetDate ?? null,
  };
}

export function getMovableDay({
  item,
  rules,
  today,
}: {
  item: PlanItem | null;
  rules: ChallengeMoveRules;
  /** The learner-local date, as a UTC-midnight label. */
  today: Date;
}): Date | null {
  const day = item?.scheduledFor ?? null;

  const waiting =
    rules.planned &&
    item &&
    isWeeklyChallengeItem(item) &&
    !readUnitCallFact(item.facts) &&
    item.status === "todo";

  const moved = day !== null && rules.movedTo.includes(toIsoDate(day));
  const beforeDate = (date: Date) => !rules.targetDate || date < rules.targetDate;

  return waiting && day && day >= today && !moved && beforeDate(getNextMonday(day)) ? day : null;
}

export function canMoveToMonday(input: Parameters<typeof getMovableDay>[0]): boolean {
  const day = getMovableDay(input);
  const monday = day && toIsoDate(getNextMonday(day));
  const { rules } = input;

  return (
    monday !== null &&
    isWeeklyMoveDateAllowed({ to: fromIsoDate(monday), today: input.today }) &&
    rules.mondayOpen &&
    !rules.heldDays.includes(monday) &&
    !rules.movedTo.includes(monday)
  );
}

export async function canMoveChallengeOnMonday({
  challenge,
  todayBlock,
}: {
  challenge: OwnedChallenge;
  todayBlock: ChallengeBlock | null;
}): Promise<boolean> {
  if (
    !isWeeklyChallengeItem(challenge.item) ||
    readUnitCallFact(challenge.item.facts) ||
    (todayBlock && !canMoveChallengeBlock(todayBlock))
  ) {
    return false;
  }

  const rules = await loadChallengeMoveRules(challenge.goal.id);

  return canMoveToMonday({ item: challenge.item, rules, today: challenge.today });
}

export async function findChallengeOn({ date, planId }: { date: Date; planId: string }) {
  const items = await prisma.planItem.findMany({
    orderBy: { position: "asc" },
    where: { kind: { in: ["checkpoint", "mock"] }, planId, scheduledFor: date, status: "todo" },
  });

  return items.find((item) => !readUnitCallFact(item.facts)) ?? null;
}

export async function applyChallengeMove({
  from,
  goalId,
  input,
  planId,
}: {
  from: Date;
  goalId: string;
  input: StudySessionTimeZoneInput;
  planId: string;
}): Promise<ApplyChallengeMoveResult> {
  const to = getNextMonday(from);

  const result = await changeGoalPlan({
    goalId,
    input: {
      operations: [{ from: toIsoDate(from), kind: "moveWeeklyEvent", to: toIsoDate(to) }],
      timeZone: input.timeZone,
    },
    trackAnalytics: false,
  });

  if (result.status === "unchanged") {
    return { status: "notFound" };
  }

  if (result.status !== "applied") {
    return result;
  }

  const moved = await findChallengeOn({ date: to, planId });

  return {
    move: {
      changeId: result.change?.id ?? null,
      date: toIsoDate(to),
      effect: result.change?.effect ?? null,
      planItemId: moved?.id ?? null,
    },
    status: "moved",
  };
}

export async function findMovedFrom(changeId: string): Promise<Date | null> {
  const change = await prisma.planChange.findUnique({ where: { id: changeId } });
  const payload = change ? parsePlanChangePayload(change.payload) : null;
  const operation = payload?.operations.find((entry) => entry.kind === "moveWeeklyEvent");

  return operation?.kind === "moveWeeklyEvent" ? fromIsoDate(operation.from) : null;
}

export async function loadMoveEffect({
  changeId,
  planId,
}: {
  changeId: string;
  planId: string;
}): Promise<PlanEffect | null> {
  const change = isUuid(changeId)
    ? await prisma.planChange.findFirst({ where: { id: changeId, planId } })
    : null;

  const payload = change ? parsePlanChangePayload(change.payload) : null;
  const moves = payload?.operations.some((operation) => operation.kind === "moveWeeklyEvent");

  return moves ? (payload?.effect ?? null) : null;
}

/** A path has no day to move a challenge to, so nothing moves it and no move is reported. */
export async function loadChallengeMove({
  challenge,
  movedBy,
  onPath,
  status,
  todayBlock,
}: {
  challenge: OwnedChallenge;
  movedBy?: string | null;
  onPath: boolean;
  status: ChallengeStatus;
  todayBlock: ChallengeBlock | null;
}) {
  if (onPath) {
    return { canMove: false, moved: null };
  }

  const [canMove, moved] = await Promise.all([
    status !== "plusRequired" && canMoveChallengeOnMonday({ challenge, todayBlock }),
    movedBy ? loadMoveEffect({ changeId: movedBy, planId: challenge.item.planId }) : null,
  ]);

  return { canMove, moved };
}
