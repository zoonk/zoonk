import "server-only";
import { type LiveCallConnection, eq, foundRow, tables } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";
import { type EntitlementViewer } from "../entitlements/_utils/entitlement-viewer";
import { lockUsageForViewer } from "../entitlements/_utils/usage-lock";
import { unchanged, writeLearnerChange } from "../learner/_utils/write-learner-change";
import { isWithinConnectWindow } from "./_utils/live-call-money";
import { type LiveCallProvider, type StartingLiveCall } from "./_utils/live-call-provider";
import { getLiveCallProvider, getProvidersFor } from "./_utils/live-call-providers";
import { refreshLiveCallViewer } from "./_utils/live-call-viewer";
import { endLiveCall } from "./end-live-call";
import { type LiveCallBrief, type LiveCallOwner } from "./live-call-owner";
import { type LiveCallProtocol, type LiveCallSdpInput } from "./live-call-setup-contract";

export type RedeemLiveCallSdpResult =
  | { protocol: LiveCallProtocol; sdp: string; sessionId: string; status: "ready" }
  | {
      status:
        | "unauthorized"
        | "notFound"
        | "callsPaused"
        | "conversationEnded"
        | "plusRequired"
        | "connectionExpired"
        | "connectionUsed"
        | "previousConnectionClosing"
        | "retryable";
    }
  /** `error` carries the failure it holds, for the route to report. */
  | { error: Error; status: "retryable" };

type Refusal = Exclude<RedeemLiveCallSdpResult, { status: "ready" }>;

type OwnedLiveCallConnection = LiveCallConnection & { userId: string };

type Prepared =
  | Refusal
  | {
      /** What each provider is told differs, such as GPT-Live's rule never to delegate. */
      getBrief: (provider: LiveCallProvider) => LiveCallBrief;
      chain: LiveCallProvider[];
      connection: OwnedLiveCallConnection;
      status: "prepared";
    };

function unusableReservation({
  connection,
  now,
}: {
  connection: LiveCallConnection;
  now: Date;
}): Refusal | null {
  if (connection.state === "reserved") {
    return isWithinConnectWindow({ connection, now }) && connection.deadlineAt > now
      ? null
      : { status: "connectionExpired" };
  }

  return connection.state === "ended" && connection.startedAt === null
    ? { status: "connectionExpired" }
    : { status: "connectionUsed" };
}

async function prepareCreation({
  connectionId,
  owner,
  providers,
  viewer: { isGuest, userId },
}: {
  connectionId: string;
  owner: LiveCallOwner<unknown>;
  providers: readonly LiveCallProvider[];
  viewer: EntitlementViewer;
}): Promise<Prepared> {
  return writeLearnerChange<Prepared>({ userId }, async (transaction) => {
    await lockUsageForViewer({ transaction, userId });

    const [connection, call] = await Promise.all([
      transaction.query.liveCallConnections.findFirst({
        where: { conversationId: owner.id, id: connectionId, userId },
      }),
      owner.load(transaction),
    ]);

    const reservedHere =
      connection && providers.includes(getLiveCallProvider(connection.liveModel));

    if (!reservedHere || !call) {
      return unchanged({ status: "notFound" as const });
    }

    if (!call.isOpen) {
      return unchanged({ status: "conversationEnded" as const });
    }

    const viewer = await refreshLiveCallViewer({
      isGuest,
      subject: call.subject,
      transaction,
      userId,
    });

    if (!viewer) {
      return unchanged({ status: "unauthorized" as const });
    }

    const refused = call.refuse(viewer);

    if (refused) {
      return unchanged(refused);
    }

    const chain = providers.filter((provider) => provider.isAvailable());
    const [first] = chain;

    if (!first) {
      return unchanged({ status: "callsPaused" as const });
    }

    const unusable = unusableReservation({ connection, now: new Date() });

    if (unusable) {
      return unchanged(unusable);
    }

    const buildBrief = await call.prepareBrief({ now: new Date(), transaction });

    const starting = foundRow(
      await transaction
        .update(tables.liveCallConnections)
        .set({ liveModel: first.model, state: "starting" })
        .where(eq(tables.liveCallConnections.id, connection.id))
        .returning(),
    );

    return {
      chain,
      connection: { ...starting, userId },
      getBrief: ({ delegates }) => buildBrief({ continuesCall: starting.continuesCall, delegates }),
      status: "prepared" as const,
    };
  });
}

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

async function abandonStart({ connectionId }: Pick<Attempt, "connectionId">) {
  const ended = await safeAsync(() => endLiveCall({ connectionId, reason: "failed" }));

  if (ended.error) {
    logWarning("[live-calls] A call that didn't start stays open until its deadline:", {
      connectionId,
      error: ended.error,
    });
  }
}

/**
 * The app gives a call 30 s to connect. Measured: Google takes up to 5 s of it to answer an offer,
 * OpenAI under one, so a provider with another behind it hands over well before the app gives up.
 */
const HAND_OVER_MS = 10_000;
const LAST_ATTEMPT_MS = 15_000;

type Connected = { protocol: LiveCallProtocol; sdp: string; sessionId: string };

/** The first provider in the chain to answer, or null when the call was ended while it was starting. */
async function connectApp({
  chain: [provider, ...rest],
  owner,
  prepared,
  ...offer
}: Pick<StartingLiveCall, "sdp" | "turns"> & {
  chain: LiveCallProvider[];
  owner: LiveCallOwner<unknown>;
  prepared: Extract<Prepared, { status: "prepared" }>;
}): Promise<Connected | null> {
  if (!provider) {
    throw new Error("A live call started without a provider.");
  }

  const [next] = rest;
  const { id: connectionId, userId } = prepared.connection;
  const attempt = { connectionId, owner, provider, userId };
  const signal = AbortSignal.timeout(next ? HAND_OVER_MS : LAST_ATTEMPT_MS);

  const opened = await safeAsync(() =>
    provider.open(
      {
        ...prepared.getBrief(provider),
        ...offer,
        signal,
        usage: {
          analytics: {
            contentScope: "personal",
            distinctId: userId,
            holdId: prepared.connection.holdId ?? undefined,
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

  return handedOver ? connectApp({ chain: rest, owner, prepared, ...offer }) : null;
}

export type RedeemLiveCallSdpInput = {
  connectionId: string;
  input: LiveCallSdpInput;
  owner: LiveCallOwner<unknown>;
  providers?: readonly LiveCallProvider[];
  viewer: EntitlementViewer;
};

/**
 * Answers the app's one offer with whichever provider takes it, so the app never tries again itself.
 * Never once an app has an answer: a call that drops is a new reservation, from the top of the chain.
 * Trusted callers only: `owner` and `viewer` are the signed-in person's.
 */
export async function redeemLiveCallSdp({
  connectionId,
  input,
  owner,
  providers = getProvidersFor(owner.purpose),
  viewer,
}: RedeemLiveCallSdpInput): Promise<RedeemLiveCallSdpResult> {
  const prepared = await prepareCreation({ connectionId, owner, providers, viewer });

  if (prepared.status !== "prepared") {
    return prepared;
  }

  const connected = await safeAsync(() =>
    connectApp({
      chain: prepared.chain,
      owner,
      prepared,
      sdp: input.sdp,
      turns: prepared.connection.continuesCall ? (input.turns ?? []) : [],
    }),
  );

  if (connected.data) {
    return { ...connected.data, status: "ready" };
  }

  await abandonStart({ connectionId });

  return connected.error
    ? { error: connected.error, status: "retryable" }
    : { status: "previousConnectionClosing" };
}
