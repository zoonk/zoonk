import "server-only";
import { countLocalSpend } from "@zoonk/ai/local-spend/local-gateway";
import {
  type LiveCallConnection,
  type LiveCallEndReason,
  db,
  foundRow,
  matching,
  tables,
} from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";
import { saveCallInWrite } from "../ai-calls/save-call";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import { getAllowanceCacheTag } from "../cache/tags";
import { lockUsageForViewer } from "../entitlements/_utils/usage-lock";
import { getConnectionPurpose } from "./_utils/connection-purpose";
import { getEndingCharge, isWithinConnectWindow } from "./_utils/live-call-money";
import { type LiveCallClosing, type LiveCallProvider } from "./_utils/live-call-provider";
import { getLiveCallProvider } from "./_utils/live-call-providers";
import { secondsBetween } from "./_utils/seconds-between";
import { settleLiveCall } from "./_utils/settle-live-call";

type OpenCall = { connection: LiveCallConnection; provider: LiveCallProvider };

/** `held`: an app is still connected, and only that app can end the call. */
export type EndLiveCallResult = { status: "ended" | "held" | "notFound" };

/**
 * An app that left says so, and its call was live until now, as was one the server hung up under it.
 * One that vanished pays up to the last time it was known to be in use: a drop's callback stands in
 * for that when nothing else did, and a call nobody came back to is free.
 */
function getLiveUntil({
  closing,
  connection: { lastActiveAt, startedAt },
  now,
  reason,
}: {
  closing: LiveCallClosing | null;
  connection: LiveCallConnection;
  now: Date;
  reason: LiveCallEndReason;
}): Date {
  if (closing === "hungUp" || reason === "learner" || reason === "completion") {
    return now;
  }

  const backAtOnce = reason === "reconnect" && closing !== "alreadyEnded";
  return lastActiveAt ?? (backAtOnce ? now : (startedAt ?? now));
}

/** `seenAt`: when whoever watches the call last found somebody on it. */
type Watched = { seenAt: Date | null };

/**
 * A call found with nobody on it costs up to when somebody last was, which is about what its provider bills. A
 * practice whose browser vanished costs its company up to when we last heard from it. When that was is the
 * browser's word, so it holds only there, where our own clock counts the minutes a day: any other call's cost is
 * what a daily budget stops at. One never heard from pays until now, so silence is never free.
 */
function getBilledUntil({
  closing,
  connection: { lastActiveAt, purpose },
  liveUntil,
  now,
  watched,
}: {
  closing: LiveCallClosing | null;
  connection: LiveCallConnection;
  liveUntil: Date;
  now: Date;
  watched?: Watched;
}): Date {
  if (watched?.seenAt && closing !== "hungUp") {
    return watched.seenAt;
  }

  return purpose === "practice" && closing === "alreadyEnded" && lastActiveAt ? liveUntil : now;
}

/** What the call cost is saved in the write that ends it, so a failed save leaves the call to end again. */
async function settle({
  closing,
  connection,
  provider,
  reason,
  watched,
}: OpenCall & {
  closing: LiveCallClosing | null;
  reason: LiveCallEndReason;
  watched?: Watched;
}): Promise<"moved" | "settled"> {
  return db.transaction(async (transaction) => {
    await lockUsageForViewer({ transaction, userId: connection.userId ?? connection.id });

    const current = foundRow(
      await transaction.query.liveCallConnections.findFirst({ where: { id: connection.id } }),
    );

    if (
      current.providerSessionId !== connection.providerSessionId ||
      current.liveModel !== connection.liveModel ||
      current.state !== connection.state
    ) {
      return "moved";
    }

    const now = new Date();
    const liveUntil = getLiveUntil({ closing, connection: current, now, reason });
    const billedUntil = getBilledUntil({ closing, connection: current, liveUntil, now, watched });
    const charge = getEndingCharge({ billedUntil, connection: current, liveUntil });

    const settled = await settleLiveCall({
      connection: current,
      ...charge,
      endReason: reason,
      now,
      transaction,
    });

    if (settled && current.startedAt) {
      const used = provider.describeUsage({
        analytics: current.userId
          ? {
              contentScope: "personal",
              distinctId: current.userId,
              holdId: current.holdId ?? undefined,
            }
          : undefined,
        costMicros: charge.costMicros,
        purpose: getConnectionPurpose(current),
        runId: current.id,
        seconds: secondsBetween(current.startedAt, billedUntil),
      });

      await saveCallInWrite(transaction, used);
      countLocalSpend({ model: used.provenance.model, usd: used.provenance.costUsd });
    }

    return "settled";
  });
}

/** Someone is about to be on a call that's starting; one whose app vanished cuts nobody off. */
async function wouldCutOff({ connection, provider: { isOn } }: OpenCall): Promise<boolean> {
  const { providerSessionId, state } = connection;

  if (state === "starting") {
    return isWithinConnectWindow({ connection, now: new Date() });
  }

  if (!isOn || !providerSessionId) {
    return false;
  }

  const { data, error } = await safeAsync(() => isOn(providerSessionId));

  if (error) {
    logWarning("[live-calls] The provider didn't say whether a call is on, so it counts as on:", {
      error,
    });
  }

  return data ?? true;
}

async function closeSession({
  connection: { providerSessionId },
  provider,
}: OpenCall): Promise<LiveCallClosing | null> {
  return providerSessionId ? provider.close(providerSessionId) : null;
}

/** Its app never got an answer, so a session it had is only tidied up. */
async function closeUnanswered(call: OpenCall) {
  const { error } = await safeAsync(() => closeSession(call));

  if (error) {
    logWarning("[live-calls] A session nobody joined wasn't closed; it closes itself:", { error });
  }
}

/**
 * Trusted callers only: ownership of the connection must already be checked. Throws when the provider
 * doesn't say how the call stands, and the call stays open: it's over only once the provider says so.
 */
export async function endLiveCall({
  connectionId,
  cutsOff = true,
  reason,
  watched,
}: {
  connectionId: string;
  /** False leaves a call someone may be on alone, as one an app still holds, whoever provides it. */
  cutsOff?: boolean;
  reason: LiveCallEndReason;
  /** From `watchLiveCall`, whose finding somebody on it isn't the learner using it. */
  watched?: Watched;
}): Promise<EndLiveCallResult> {
  const connection = await db.query.liveCallConnections.findFirst({ where: { id: connectionId } });

  if (!connection) {
    return { status: "notFound" };
  }

  if (connection.state === "ended") {
    return { status: "ended" };
  }

  const provider = getLiveCallProvider(connection.liveModel);

  const call = { connection, provider };

  if (!cutsOff && (await wouldCutOff(call))) {
    return { status: "held" };
  }

  // Called off before anyone is asked, so a start on its way finds it ended and no other provider
  // takes it over.
  const unanswered = connection.state !== "live";
  const closing = unanswered ? null : await closeSession(call);

  if (closing === "held") {
    if (watched) {
      return { status: "held" };
    }

    await db
      .update(tables.liveCallConnections)
      .set({ lastActiveAt: new Date() })
      .where(matching.liveCallConnections({ id: connection.id, state: "live" }));

    return { status: "held" };
  }

  const settled = await settle({ ...call, closing, reason, watched });

  // A provider was given the call meanwhile, so what was said before, or never asked, no longer holds.
  if (settled === "moved") {
    return endLiveCall({ connectionId, cutsOff, reason, watched });
  }

  if (unanswered) {
    await closeUnanswered(call);
  }

  if (connection.userId) {
    revalidateCacheTags([getAllowanceCacheTag(connection.userId)]);
  }

  return { status: "ended" };
}
