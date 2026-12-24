import {
  type LanguageConversation,
  type TransactionClient,
  and,
  countRows,
  queryRows,
  sql,
} from "@zoonk/db";
import { MS_PER_SECOND } from "@zoonk/utils/date";
import {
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
  transaction,
}: {
  conversation: LanguageConversation;
  now: Date;
  transaction: TransactionClient;
}): Promise<RequestedCall | null> {
  const connected = await transaction.orm.public.LiveCallConnection.where((row) =>
    and(
      row.conversationId.eq(conversation.id),
      row.providerSessionId.isNotNull(),
      row.startedAt.isNotNull(),
    ),
  )
    .orderBy((row) => row.createdAt.asc())
    .all();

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
  const open = await transaction.orm.public.LiveCallConnection.where((row) =>
    and(row.state.neq("ended"), row.userId.eq(userId)),
  ).all();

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
  const [row] = await queryRows(sql`SELECT uuidv7()::text AS id`, { id: "pg/text@1" }, transaction);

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
  const conversation = await transaction.orm.public.LanguageConversation.where({
    id: conversationId,
    userId: viewer.userId,
  }).first();

  if (!conversation) {
    return { status: "notFound" };
  }

  if (conversation.status !== "ready" || conversation.reviewRunId !== null) {
    return { status: "conversationEnded" };
  }

  if (isPlusOnlyLiveCall(conversation) && viewer.tier !== "plus") {
    return { status: "plusRequired" };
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

  const today = await countRows(
    transaction.orm.public.LiveCallConnection.where((row) =>
      and(row.createdAt.gte(getUsagePeriodStarts(now).day), row.userId.eq(viewer.userId)),
    ),
  );

  if (today >= LIVE_CALL_ATTEMPTS_PER_DAY) {
    return { period: "day", status: "connectionLimitReached" };
  }

  const call = await requestCall({ conversation, now, transaction });

  if (!call) {
    return { status: "conversationEnded" };
  }

  return holdCallTime({ ...call, conversation, now, provider, transaction, viewer });
}

async function holdCallTime({
  conversation,
  now,
  provider,
  reconnect,
  seconds,
  transaction,
  viewer,
}: RequestedCall & {
  conversation: LanguageConversation;
  now: Date;
  provider: LiveCallProvider;
  transaction: TransactionClient;
  viewer: EntitlementViewer;
}): Promise<LiveCallReservationResult> {
  const id = await newConnectionId(transaction);
  const costMicros = getLiveCallReservationMicros(seconds);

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

  const connection = await transaction.orm.public.LiveCallConnection.create({
    continuesCall: reconnect,
    conversationId: conversation.id,
    costMicros,
    createdAt: now,
    deadlineAt: new Date(now.getTime() + (seconds + LIVE_CALL_WRAP_UP_SECONDS) * MS_PER_SECOND),
    heldSeconds: seconds,
    id,
    liveModel: provider.model,
    userId: viewer.userId,
  });

  return { connection, status: "reserved" };
}
