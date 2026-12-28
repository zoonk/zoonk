import {
  type LanguageConversation,
  type SkillTest,
  type TransactionClient,
  foundRow,
  matching,
  sql,
  tables,
} from "@zoonk/db";
import { MS_PER_SECOND } from "@zoonk/utils/date";
import {
  connectedTalkSeconds,
  getEndingCharge,
  getTalkEndsAt,
} from "../../language/conversations/_utils/live-call-money";
import { isPlusOnlyLiveCall } from "../../language/conversations/_utils/live-call-plus";
import { type LiveCallProvider } from "../../language/conversations/_utils/live-call-provider";
import { settleLiveCall } from "../../language/conversations/_utils/settle-live-call";
import {
  type LiveCallRefusal,
  type LiveCallReservationResult,
} from "../../language/conversations/live-call-contract";
import { wasHeard } from "../../skill-tests/heard-calls";
import { resumeClock } from "../../skill-tests/resume-clock";
import { canTalk } from "../../skill-tests/sitting-close";
import {
  LIVE_CALL_ATTEMPTS_PER_DAY,
  LIVE_CALL_WRAP_UP_SECONDS,
  getLiveCallReservationMicros,
} from "../limits";
import { claimUsageInTransaction } from "./claim-usage-in-transaction";
import { type EntitlementViewer } from "./entitlement-viewer";
import { getUsagePeriodStarts } from "./usage-periods";

const SECONDS_PER_MINUTE = 60;

/**
 * A dropped call its provider still holds doesn't keep the learner from calling back, once and only while
 * that call had time left: otherwise a tampered app could hold calls side by side past their end.
 */
const MAX_HELD_CALLS = 1;

type RequestedCall = { reconnect: boolean; seconds: number };

/**
 * A call that connected finishes, so a reconnect keeps what's left of its talk window, whatever the
 * allowance; a connection that never got its answer started nothing. A connection made inside a
 * window continues it, one made after opens a new one. Once the window is over, a checkpoint has
 * ended and other calls start over.
 */
async function requestCall({
  conversation,
  now,
  test,
  transaction,
}: {
  conversation: LanguageConversation;
  now: Date;
  test: Pick<SkillTest, "heard"> | null;
  transaction: TransactionClient;
}): Promise<RequestedCall | null> {
  const connected = await transaction.query.liveCallConnections.findMany({
    orderBy: { createdAt: "asc" },
    where: {
      conversationId: conversation.id,
      providerSessionId: { isNotNull: true },
      startedAt: { isNotNull: true },
    },
  });

  if (test) {
    const heard = connected.filter((call) => wasHeard(test.heard, call));
    const seconds = conversation.minutes * SECONDS_PER_MINUTE - connectedTalkSeconds(heard, now);
    return seconds > 0 ? { reconnect: heard.length > 0, seconds } : null;
  }

  const windowEndsAt = connected.reduce<number | null>(
    (endsAt, connection) =>
      endsAt !== null && connection.createdAt.getTime() < endsAt
        ? endsAt
        : getTalkEndsAt(connection),
    null,
  );

  const left =
    windowEndsAt === null ? 0 : Math.floor((windowEndsAt - now.getTime()) / MS_PER_SECOND);

  if (left > 0) {
    return { reconnect: true, seconds: left };
  }

  if (windowEndsAt !== null && conversation.kind === "checkpoint") {
    return null;
  }

  return { reconnect: false, seconds: conversation.minutes * SECONDS_PER_MINUTE };
}

async function clearOpenConnection({
  conversationId,
  now,
  transaction,
  userId,
}: {
  conversationId: string;
  now: Date;
  transaction: TransactionClient;
  userId: string;
}): Promise<LiveCallRefusal | null> {
  const open = await transaction.query.liveCallConnections.findMany({
    where: { state: { ne: "ended" }, userId },
  });

  const reservations = open.filter((connection) => connection.state === "reserved");
  const running = open.filter((connection) => connection.state !== "reserved");
  const elsewhere = running.find((connection) => connection.conversationId !== conversationId);

  await Promise.all(
    reservations.map((connection) =>
      settleLiveCall({
        connection,
        ...getEndingCharge({ connection, liveUntil: now, now }),
        endReason: "reconnect",
        now,
        transaction,
      }),
    ),
  );

  if (elsewhere) {
    return {
      connectionId: elsewhere.id,
      conversationId: elsewhere.conversationId,
      status: "callInProgress",
    };
  }

  const overstayed = running.some((connection) => connection.deadlineAt <= now);

  return overstayed || running.length > MAX_HELD_CALLS
    ? { status: "previousConnectionClosing" }
    : null;
}

async function newConnectionId(transaction: TransactionClient): Promise<string> {
  const [row] = (await transaction.execute<{ id: string }>(sql`SELECT uuidv7()::text AS id`)).rows;

  if (!row) {
    throw new Error("PostgreSQL returned no id");
  }

  return row.id;
}

/** Caller must hold the learner's lock; reserves call time and spend atomically. */
export async function reserveLiveCall({
  conversationId,
  now,
  provider,
  transaction,
  viewer,
}: {
  conversationId: string;
  now: Date;
  provider: LiveCallProvider;
  transaction: TransactionClient;
  viewer: EntitlementViewer;
}): Promise<LiveCallReservationResult> {
  const conversation = await transaction.query.languageConversations.findFirst({
    where: { id: conversationId, userId: viewer.userId },
    with: {
      skillTest: {
        columns: { dueAt: true, finishedAt: true, heard: true, id: true, pausedAt: true },
      },
    },
  });

  if (!conversation) {
    return { status: "notFound" };
  }

  if (conversation.status !== "ready" || conversation.reviewRunId !== null) {
    return { status: "conversationEnded" };
  }

  if (isPlusOnlyLiveCall(conversation) && viewer.tier !== "plus") {
    return { status: "plusRequired" };
  }

  const test = conversation.skillTest;

  if (
    test &&
    !(await canTalk(transaction, { conversationId, now, sitting: test, userId: viewer.userId }))
  ) {
    return { status: "conversationEnded" };
  }

  const open = await clearOpenConnection({
    conversationId,
    now,
    transaction,
    userId: viewer.userId,
  });

  if (open) {
    return open;
  }

  const today = await transaction.$count(
    tables.liveCallConnections,
    matching.liveCallConnections({
      createdAt: { gte: getUsagePeriodStarts(now).day },
      userId: viewer.userId,
    }),
  );

  if (today >= LIVE_CALL_ATTEMPTS_PER_DAY) {
    return { period: "day", status: "connectionLimitReached" };
  }

  const call = await requestCall({ conversation, now, test, transaction });

  if (!call) {
    return { status: "conversationEnded" };
  }

  if (test) {
    await resumeClock(transaction, test);
  }

  return holdCallTime({
    prepaid: Boolean(test),
    ...call,
    conversation,
    now,
    provider,
    transaction,
    viewer,
  });
}

async function holdCallTime({
  prepaid,
  conversation,
  now,
  provider,
  reconnect,
  seconds,
  transaction,
  viewer,
}: RequestedCall & {
  prepaid: boolean;
  conversation: LanguageConversation;
  now: Date;
  provider: LiveCallProvider;
  transaction: TransactionClient;
  viewer: EntitlementViewer;
}): Promise<LiveCallReservationResult> {
  const id = await newConnectionId(transaction);
  const costMicros = getLiveCallReservationMicros(seconds);

  if (!prepaid) {
    const { decision } = await claimUsageInTransaction({
      continuing: reconnect,
      costMicros,
      generated: false,
      kind: "conversation",
      now,
      seconds,
      targetId: id,
      transaction,
      viewer,
    });

    if (decision.status !== "allowed") {
      return decision;
    }
  }

  const connection = foundRow(
    await transaction
      .insert(tables.liveCallConnections)
      .values({
        continuesCall: reconnect,
        conversationId: conversation.id,
        costMicros,
        createdAt: now,
        deadlineAt: new Date(now.getTime() + (seconds + LIVE_CALL_WRAP_UP_SECONDS) * MS_PER_SECOND),
        heldSeconds: seconds,
        id,
        liveModel: provider.model,
        userId: viewer.userId,
      })
      .returning(),
  );

  return { connection, status: "reserved" };
}
