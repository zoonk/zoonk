import { type TransactionClient, foundRow, matching, sql, tables } from "@zoonk/db";
import { MS_PER_SECOND } from "@zoonk/utils/date";
import { claimUsageInTransaction } from "../../entitlements/_utils/claim-usage-in-transaction";
import { type EntitlementViewer, forSubject } from "../../entitlements/_utils/entitlement-viewer";
import { getUsagePeriodStarts } from "../../entitlements/_utils/usage-periods";
import { type UsageDecision } from "../../entitlements/contract";
import { type LiveCallRefusal, type LiveCallReservationResult } from "../live-call-contract";
import {
  LIVE_CALL_ATTEMPTS_PER_DAY,
  LIVE_CALL_WRAP_UP_SECONDS,
  getLiveCallReservationMicros,
} from "../live-call-limits";
import { type LiveCallOwner, type OwnedCall } from "../live-call-owner";
import { getConnectionPurpose, toSavedPurpose } from "./connection-purpose";
import { getEndingCharge, getTalkEndsAt } from "./live-call-money";
import { type LiveCallProvider } from "./live-call-provider";
import { settleLiveCall } from "./settle-live-call";

const SECONDS_PER_MINUTE = 60;

/**
 * A dropped call its provider still holds doesn't keep the learner from calling back, once and only while
 * that call had time left: otherwise a tampered app could hold calls side by side past their end.
 */
const MAX_HELD_CALLS = 1;

type RequestedCall = {
  /** The company that pays for the call a reconnect goes on with. */
  payerId?: string;
  reconnect: boolean;
  seconds: number;
};

/**
 * A call that connected finishes, so a reconnect keeps what's left of its talk window, whatever the
 * allowance; a connection that never got its answer started nothing. A connection made inside a
 * window continues it, one made after opens a new one, when the owner lets the call start over.
 */
async function requestCall({
  call,
  now,
  ownerId,
  transaction,
}: {
  call: OwnedCall<unknown>;
  now: Date;
  ownerId: string;
  transaction: TransactionClient;
}): Promise<RequestedCall | null> {
  const connected = await transaction.query.liveCallConnections.findMany({
    orderBy: { createdAt: "asc" },
    where: {
      conversationId: ownerId,
      providerSessionId: { isNotNull: true },
      startedAt: { isNotNull: true },
    },
  });

  if (call.heardOnly) {
    return call.heardOnly.takeTime({ connected, now, transaction });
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
    const payerId = connected.at(-1)?.payerOrganizationId ?? undefined;
    return { payerId, reconnect: true, seconds: left };
  }

  if (windowEndsAt !== null && call.afterItsTime === "ends") {
    return null;
  }

  return { reconnect: false, seconds: call.minutes * SECONDS_PER_MINUTE };
}

async function clearOpenConnection({
  now,
  ownerId,
  transaction,
  userId,
}: {
  now: Date;
  ownerId: string;
  transaction: TransactionClient;
  userId: string;
}): Promise<LiveCallRefusal | null> {
  const open = await transaction.query.liveCallConnections.findMany({
    where: { state: { ne: "ended" }, userId },
  });

  const reservations = open.filter((connection) => connection.state === "reserved");
  const running = open.filter((connection) => connection.state !== "reserved");
  const elsewhere = running.find((connection) => connection.conversationId !== ownerId);

  await Promise.all(
    reservations.map((connection) =>
      settleLiveCall({
        connection,
        ...getEndingCharge({ billedUntil: now, connection, liveUntil: now }),
        endReason: "reconnect",
        now,
        transaction,
      }),
    ),
  );

  if (elsewhere) {
    return {
      connectionId: elsewhere.id,
      owner: { id: elsewhere.conversationId, purpose: getConnectionPurpose(elsewhere) },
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
  now,
  owner,
  provider,
  transaction,
  viewer: asked,
}: {
  now: Date;
  owner: LiveCallOwner<unknown>;
  provider: LiveCallProvider;
  transaction: TransactionClient;
  viewer: EntitlementViewer;
}): Promise<LiveCallReservationResult> {
  const call = await owner.load(transaction);

  if (!call) {
    return { status: "notFound" };
  }

  if (!call.isOpen) {
    return { status: "conversationEnded" };
  }

  const { subject } = call;
  const viewer = await forSubject(transaction, asked, subject);
  const refused = call.refuse(viewer);

  if (refused) {
    return refused;
  }

  if (call.heardOnly && !(await call.heardOnly.canTalk({ now, transaction }))) {
    return { status: "conversationEnded" };
  }

  const open = await clearOpenConnection({
    now,
    ownerId: owner.id,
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

  const requested = await requestCall({ call, now, ownerId: owner.id, transaction });

  if (!requested) {
    return { status: "conversationEnded" };
  }

  return holdCallTime({ ...requested, call, now, owner, provider, transaction, viewer });
}

type HeldMoney = { costMicros: number; holdId: string | null; payerId: string | null };

/** Takes the call from the person's own allowance, or from the company that pays for this goal. */
async function claimMoney({
  call: { subject },
  costMicros,
  id,
  now,
  reconnect,
  seconds,
  transaction,
  viewer,
}: Pick<RequestedCall, "reconnect" | "seconds"> & {
  call: OwnedCall<unknown>;
  costMicros: number;
  id: string;
  now: Date;
  transaction: TransactionClient;
  viewer: EntitlementViewer;
}): Promise<HeldMoney | { refused: Exclude<UsageDecision, { status: "allowed" }> }> {
  const { decision } = await claimUsageInTransaction({
    continuing: reconnect,
    costMicros,
    generated: false,
    kind: "conversation",
    now,
    seconds,
    subject,
    targetId: id,
    transaction,
    viewer,
  });

  if (decision.status !== "allowed") {
    return { refused: decision };
  }

  const holdId = decision.holdId ?? null;
  return { costMicros, holdId, payerId: holdId ? (viewer.payerId ?? null) : null };
}

async function holdCallTime({
  call,
  now,
  owner,
  payerId,
  provider,
  reconnect,
  seconds,
  transaction,
  viewer: asked,
}: RequestedCall & {
  call: OwnedCall<unknown>;
  now: Date;
  owner: LiveCallOwner<unknown>;
  provider: LiveCallProvider;
  transaction: TransactionClient;
  viewer: EntitlementViewer;
}): Promise<LiveCallReservationResult> {
  // A call goes on with whoever pays for it, even once their month is full or the person left.
  const viewer = reconnect ? { ...asked, covers: undefined, payerId } : asked;
  const id = await newConnectionId(transaction);
  const costMicros = getLiveCallReservationMicros(seconds);

  // The owner's money was set aside with the owner, so this only says what the call may come to.
  const money = call.money
    ? {
        ...call.money,
        costMicros: provider.getCostMicros(seconds + LIVE_CALL_WRAP_UP_SECONDS, owner.purpose),
      }
    : await claimMoney({ call, costMicros, id, now, reconnect, seconds, transaction, viewer });

  if ("refused" in money) {
    return money.refused;
  }

  const connection = foundRow(
    await transaction
      .insert(tables.liveCallConnections)
      .values({
        continuesCall: reconnect,
        conversationId: owner.id,
        costMicros,
        createdAt: now,
        deadlineAt: new Date(now.getTime() + (seconds + LIVE_CALL_WRAP_UP_SECONDS) * MS_PER_SECOND),
        heldSeconds: seconds,
        holdId: money.holdId,
        id,
        liveModel: provider.model,
        payerOrganizationId: money.payerId,
        purpose: toSavedPurpose(owner.purpose),
        userId: viewer.userId,
      })
      .returning(),
  );

  return { connection, status: "reserved" };
}
