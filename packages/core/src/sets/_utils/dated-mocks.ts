import { type Goal, type TransactionClient, prisma } from "@zoonk/db";
import { findActiveSubscriptionForUser } from "../../auth/subscription";
import { getDaysToExam } from "../../exams/final-stretch/final-stretch-rules";
import { fromIsoDate, toIsoDate } from "../../plans/path/plan-date";
import { type MockTurn, type PlanSettings } from "../../plans/path/plan-state";
import { NO_MOCK_DAYS } from "./due-long-task";

/**
 * Where a mock the learner dated stands today: `waiting` before its day, `due` from it, `active`
 * once its sitting started, and `over` once that sitting ended or was skipped.
 */
export type TurnState = MockTurn & {
  startedAt: Date | null;
  status: "active" | "due" | "over" | "waiting";
};

const DATED_MOCK_PREFIX = "mock:";

/** A dated mock's stop key; its turn's id is what a start or a skip sends as `setId`. */
export function getDatedMockKey(turnId: string): string {
  return `${DATED_MOCK_PREFIX}${turnId}`;
}

export function isDatedMockKey(key: string): boolean {
  return key.startsWith(DATED_MOCK_PREFIX) && key.length > DATED_MOCK_PREFIX.length;
}

function toStatus({
  block,
  today,
  turn,
}: {
  block: { status: string } | undefined;
  today: string;
  turn: MockTurn;
}): TurnState["status"] {
  if (turn.blockId) {
    return !block || block.status === "completed" || block.status === "skipped"
      ? "over"
      : "active";
  }

  return turn.from <= today ? "due" : "waiting";
}

export async function loadTurnStates({
  client = prisma,
  settings,
  today,
}: {
  client?: Pick<TransactionClient, "studySessionBlock">;
  settings: Pick<PlanSettings, "mocks">;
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

  return turns.map((turn) => {
    const block = turn.blockId ? byId.get(turn.blockId) : undefined;

    return {
      ...turn,
      startedAt: block?.startedAt ?? null,
      status: toStatus({ block, today: day, turn }),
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
  today,
  turns,
}: {
  goal: Pick<Goal, "targetDate" | "userId">;
  today: Date;
  turns: readonly { from: string }[];
}): Promise<"pastDate" | "plusRequired" | "tooCloseToExam" | null> {
  if (turns.some((turn) => turn.from < toIsoDate(today))) {
    return "pastDate";
  }

  const tooClose = turns.some((turn) => {
    const left = getDaysToExam({ targetDate: goal.targetDate, today: fromIsoDate(turn.from) });
    return left !== null && left <= NO_MOCK_DAYS;
  });

  if (tooClose) {
    return "tooCloseToExam";
  }

  const subscription = await findActiveSubscriptionForUser({
    client: prisma,
    now: new Date(),
    userId: goal.userId,
  });

  return subscription ? null : "plusRequired";
}
