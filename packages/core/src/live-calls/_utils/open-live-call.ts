import "server-only";
import { type LiveCallConnection, eq, foundRow, tables } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";
import { lockUsageForViewer } from "../../entitlements/_utils/usage-lock";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { endLiveCall } from "../end-live-call";
import { type LiveCallBrief, type LiveCallOwner } from "../live-call-owner";
import { type LiveCallProtocol } from "../live-call-setup-contract";
import { type LiveCallProvider, type StartingLiveCall } from "./live-call-provider";

type Attempt = {
  connectionId: string;
  owner: LiveCallOwner<unknown>;
  provider: LiveCallProvider;
  userId: string;
};

/**
 * Moves a start on only while nothing ended it and `provider` still has it: an answer that comes
 * after another provider took over is dropped, with its session, which nobody can connect to.
 */
async function moveStart({
  connectionId,
  data,
  owner,
  provider,
  userId,
}: Attempt & {
  data: Partial<
    Pick<LiveCallConnection, "liveModel" | "providerSessionId" | "startedAt" | "state">
  >;
}): Promise<boolean> {
  return writeLearnerChange<boolean>({ userId }, async (transaction) => {
    await lockUsageForViewer({ transaction, userId });

    const connection = foundRow(
      await transaction.query.liveCallConnections.findFirst({ where: { id: connectionId } }),
    );

    const call = await owner.load(transaction);

    if (
      connection.state !== "starting" ||
      connection.liveModel !== provider.model ||
      !call?.isOpen
    ) {
      return unchanged(false);
    }

    foundRow(
      await transaction
        .update(tables.liveCallConnections)
        .set(data)
        .where(eq(tables.liveCallConnections.id, connection.id))
        .returning({ id: tables.liveCallConnections.id }),
    );

    if (data.startedAt) {
      await owner.onLive({ liveModel: provider.model, startedAt: data.startedAt, transaction });
    }

    return true;
  });
}

export async function abandonStart({ connectionId }: Pick<Attempt, "connectionId">) {
  const ended = await safeAsync(() => endLiveCall({ connectionId, reason: "failed" }));

  if (ended.error) {
    logWarning("[live-calls] A call that didn't start stays open until its deadline:", {
      connectionId,
      error: ended.error,
    });
  }
}

/**
 * The app gives a call 30 s to connect. Google can take several of them to answer an offer, OpenAI
 * far fewer, so a provider with another behind it hands over well before the app gives up.
 */
const HAND_OVER_MS = 10_000;
const LAST_ATTEMPT_MS = 15_000;

type Connected = { protocol: LiveCallProtocol; sdp: string; sessionId: string };

/** The first provider in the chain to answer, or null when the call was ended while it was starting. */
export async function openLiveCall({
  chain: [provider, ...rest],
  connection,
  getBrief,
  owner,
  ...offer
}: Pick<StartingLiveCall, "sdp" | "turns"> & {
  chain: LiveCallProvider[];
  connection: Pick<LiveCallConnection, "holdId" | "id"> & { userId: string };
  getBrief: (provider: LiveCallProvider) => LiveCallBrief;
  owner: LiveCallOwner<unknown>;
}): Promise<Connected | null> {
  if (!provider) {
    throw new Error("A live call started without a provider.");
  }

  const [next] = rest;
  const { id: connectionId, userId } = connection;
  const attempt = { connectionId, owner, provider, userId };
  const signal = AbortSignal.timeout(next ? HAND_OVER_MS : LAST_ATTEMPT_MS);

  const opened = await safeAsync(() =>
    provider.open(
      {
        ...getBrief(provider),
        ...offer,
        signal,
        usage: {
          analytics: {
            contentScope: "personal",
            distinctId: userId,
            holdId: connection.holdId ?? undefined,
          },
          purpose: owner.purpose,
          runId: connectionId,
        },
      },
      {
        goLive: (providerSessionId, startedAt) =>
          moveStart({ ...attempt, data: { providerSessionId, startedAt, state: "live" } }),
        save: (providerSessionId) => moveStart({ ...attempt, data: { providerSessionId } }),
      },
    ),
  );

  if (!opened.error) {
    return opened.data && { ...opened.data, protocol: provider.protocol };
  }

  if (!next) {
    throw opened.error;
  }

  logWarning("[live-calls] A provider couldn't start a call, so the next one takes it:", {
    connectionId,
    error: opened.error,
    from: provider.model,
    to: next.model,
  });

  const handedOver = await moveStart({
    ...attempt,
    data: { liveModel: next.model, providerSessionId: null },
  });

  return handedOver ? openLiveCall({ chain: rest, connection, getBrief, owner, ...offer }) : null;
}
