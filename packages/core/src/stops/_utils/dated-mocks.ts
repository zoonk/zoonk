import { type Goal, type TransactionClient, prisma } from "@zoonk/db";
import { findActiveSubscriptionForUser } from "../../auth/subscription";
import { getDaysToExam } from "../../exams/final-stretch/final-stretch-rules";
import { addDays, fromIsoDate, toIsoDate } from "../../plans/path/plan-date";
import { type MockTurn, type PlanSettings, type PlanState } from "../../plans/path/plan-state";
import { NO_MOCK_DAYS } from "./due-long-task";
import { loadPaperDays } from "./long-task-size";

/** Mocks dated and not yet started that a plan keeps at once: a week of them. */
const MAX_WAITING_TURNS = 7;

/**
 * Where a mock the learner dated stands today: `waiting` before its day, `due` from it, `active`
 * once its sitting started, and `over` once that sitting ended or was skipped.
 */
export type TurnState = MockTurn & {
  startedAt: Date | null;
  status: "active" | "due" | "over" | "waiting";
};

/** Not `mock:`, which a mock the plan brought on its own keys by the lessons studied before it. */
const DATED_MOCK_PREFIX = "datedMock:";

/** A dated mock's stop key, which names its turn. */
export function getDatedMockKey(turnId: string): string {
  return `${DATED_MOCK_PREFIX}${turnId}`;
}

/** The turn a dated mock's stop key names; null for any other key. */
export function readDatedMockKey(key: string): string | null {
  return key.startsWith(DATED_MOCK_PREFIX) && key.length > DATED_MOCK_PREFIX.length
    ? key.slice(DATED_MOCK_PREFIX.length)
    : null;
}

/** An unstarted one in the exam's last days is over: a full paper there would take rest's place. */
function toStatus({
  block,
  resting,
  today,
  turn,
}: {
  block: { status: string } | undefined;
  resting: boolean;
  today: string;
  turn: MockTurn;
}): TurnState["status"] {
  if (turn.blockId) {
    return !block || block.status === "completed" || block.status === "skipped" ? "over" : "active";
  }

  if (resting) {
    return "over";
  }

  return turn.from <= today ? "due" : "waiting";
}

export async function loadTurnStates({
  client = prisma,
  settings,
  targetDate,
  today,
}: {
  client?: Pick<TransactionClient, "studySessionBlock">;
  settings: Pick<PlanSettings, "mocks">;
  targetDate: Date | null;
  today: Date;
}): Promise<TurnState[]> {
  const { turns } = settings.mocks;
  const blockIds = turns.flatMap((turn) => turn.blockId ?? []);

  const blocks =
    blockIds.length > 0
      ? await client.studySessionBlock.findMany({
          select: { id: true, startedAt: true, status: true },
          where: { id: { in: blockIds } },
        })
      : [];

  const byId = new Map(blocks.map((block) => [block.id, block]));
  const day = toIsoDate(today);
  const left = getDaysToExam({ targetDate, today });
  const resting = left !== null && left <= NO_MOCK_DAYS;

  return turns.map((turn) => {
    const block = turn.blockId ? byId.get(turn.blockId) : undefined;

    return {
      ...turn,
      startedAt: block?.startedAt ?? null,
      status: toStatus({ block, resting, today: day, turn }),
    };
  });
}

/** The dated mock the learner meets now: one under way first, else the earliest due. */
export function findShownTurn(turns: readonly TurnState[]): TurnState | null {
  return (
    turns.find((turn) => turn.status === "active") ??
    turns.find((turn) => turn.status === "due") ??
    null
  );
}

/** Until every dated mock is taken or skipped, no automatic long task comes before it. */
export function isHeldForTurn(turns: readonly TurnState[]): boolean {
  return turns.some((turn) => turn.status !== "over");
}

/** The settings with one turn changed, or dropped when `change` returns null. */
export function withTurn({
  change,
  settings,
  turnId,
}: {
  change: (turn: MockTurn) => MockTurn | null;
  settings: PlanSettings;
  turnId: string;
}): PlanSettings {
  return {
    ...settings,
    mocks: {
      ...settings.mocks,
      turns: settings.mocks.turns.flatMap((turn) =>
        turn.id === turnId ? (change(turn) ?? []) : [turn],
      ),
    },
  };
}

/**
 * Why mocks dated on these days can't go in the plan, whoever sends them: a day that has passed, one
 * in the exam's last days (a full paper there takes the place of rest), or a learner whose plan has
 * no mock exams. Null when they can.
 */
export async function checkMockTurns({
  goal,
  state,
  today,
  turns,
}: {
  goal: Goal;
  /** The plan as the change leaves it, with the exam date it sets. */
  state?: Pick<PlanState, "goal" | "settings">;
  today: Date;
  turns: readonly { day: number | null; from: string }[];
}): Promise<"badMockDay" | "pastDate" | "plusRequired" | "tooCloseToExam" | "tooManyMocks" | null> {
  if (turns.some((turn) => turn.from < toIsoDate(today))) {
    return "pastDate";
  }

  const date = state?.goal.targetDate;
  const targetDate = date ? fromIsoDate(date) : goal.targetDate;

  const tooClose = turns.some((turn) => {
    const left = getDaysToExam({ targetDate, today: fromIsoDate(turn.from) });
    return left !== null && left <= NO_MOCK_DAYS;
  });

  if (tooClose) {
    return "tooCloseToExam";
  }

  const waiting = state?.settings.mocks.turns.filter((turn) => !turn.blockId).length ?? 0;

  if (waiting > MAX_WAITING_TURNS) {
    return "tooManyMocks";
  }

  const days = await loadPaperDays(goal);

  if (turns.some((turn) => !days.includes(turn.day))) {
    return "badMockDay";
  }

  const subscription = await findActiveSubscriptionForUser({
    client: prisma,
    now: new Date(),
    userId: goal.userId,
  });

  return subscription ? null : "plusRequired";
}

/** "Later" moves a dated mock to the learner's next day, never into the exam's last days. */
export function canDeferTurn({
  goal,
  today,
}: {
  goal: Pick<Goal, "targetDate">;
  today: Date;
}): boolean {
  const left = getDaysToExam({ targetDate: goal.targetDate, today: addDays(today, 1) });
  return left === null || left > NO_MOCK_DAYS;
}
