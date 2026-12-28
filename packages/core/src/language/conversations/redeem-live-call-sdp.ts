import "server-only";
import { type LiveCallConnection, eq, foundRow, matching, tables } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";
import { getStoredScript } from "@zoonk/utils/reading-script";
import { getEntitlementViewer } from "../../entitlements/_utils/entitlement-viewer";
import { refreshLiveCallViewer } from "../../entitlements/_utils/live-call-viewer";
import { lockUsageForViewer } from "../../entitlements/_utils/usage-lock";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { readCallNote } from "../../memory/call-fact";
import { getReaderScript, loadReadingScripts } from "../reading-script/_utils/reader-script";
import { getLiveCallBuilder } from "./_utils/conversation-view";
import { isWithinConnectWindow } from "./_utils/live-call-money";
import { isPlusOnlyLiveCall } from "./_utils/live-call-plus";
import { type LiveCallProvider, type StartingLiveCall } from "./_utils/live-call-provider";
import { LIVE_CALL_PROVIDERS, getLiveCallProvider } from "./_utils/live-call-providers";
import { type LiveCallProtocol, type LiveCallSdpInput } from "./conversation-contract";
import { endLiveCall } from "./end-live-call";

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
        | "previousConnectionClosing";
    }
  /** `error` carries the failure it holds, for the route to report. */
  | { error: Error; status: "retryable" };

type Refusal = Exclude<RedeemLiveCallSdpResult, { status: "ready" }>;

type OwnedLiveCallConnection = LiveCallConnection & { userId: string };

type Prepared =
  | Refusal
  | {
      /** What each provider is told differs, such as GPT-Live's rule never to delegate. */
      buildCall: (
        provider: LiveCallProvider,
      ) => Omit<StartingLiveCall, "sdp" | "signal" | "turns" | "usage">;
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
  conversationId,
  isGuest,
  organizationId,
  providers,
  userId,
}: {
  connectionId: string;
  conversationId: string;
  isGuest: boolean;
  /** The company whose site the call starts on. */
  organizationId?: string;
  providers: readonly LiveCallProvider[];
  userId: string;
}): Promise<Prepared> {
  return writeLearnerChange<Prepared>({ userId }, async (transaction) => {
    await lockUsageForViewer({ transaction, userId });
    const now = new Date();

    const [connection, conversation, learnerNote] = await Promise.all([
      transaction.query.liveCallConnections.findFirst({
        where: { conversationId, id: connectionId, userId },
      }),
      transaction.query.languageConversations.findFirst({
        where: { id: conversationId, ...(organizationId && { goal: { organizationId } }), userId },
        with: { skillTest: { columns: { dueAt: true, finishedAt: true } } },
      }),
      readCallNote({ conversationId, now, transaction, userId }),
    ]);

    const reservedHere =
      connection && providers.includes(getLiveCallProvider(connection.liveModel));

    if (!reservedHere || !conversation) {
      return unchanged({ status: "notFound" as const });
    }

    const test = conversation.skillTest;

    if (test && (test.dueAt <= now || test.finishedAt)) {
      return unchanged({ status: "conversationEnded" as const });
    }

    const language = conversation.targetLanguage;
    const scripts = getStoredScript(language) ? await loadReadingScripts(userId, transaction) : {};
    const readingScript = getReaderScript({ language, scripts });

    const getBuilder = ({ delegates }: Pick<LiveCallProvider, "delegates">) =>
      getLiveCallBuilder({
        delegates,
        learnerNote: test ? undefined : learnerNote,
        readingScript,
        row: conversation,
      });

    const chain = providers.filter((provider) => provider.isAvailable());
    const [first] = chain;

    if (!getBuilder({ delegates: false }) || conversation.reviewRunId !== null) {
      return unchanged({ status: "conversationEnded" as const });
    }

    const viewer = await refreshLiveCallViewer({ isGuest, now, transaction, userId });

    if (isPlusOnlyLiveCall(conversation) && viewer?.tier !== "plus") {
      return unchanged({ status: "plusRequired" as const });
    }

    if (!first) {
      return unchanged({ status: "callsPaused" as const });
    }

    const unusable = unusableReservation({ connection, now: new Date() });

    if (unusable) {
      return unchanged(unusable);
    }

    const starting = foundRow(
      await transaction
        .update(tables.liveCallConnections)
        .set({ liveModel: first.model, state: "starting" })
        .where(eq(tables.liveCallConnections.id, connection.id))
        .returning(),
    );

    return {
      buildCall: (provider) => {
        const call = getBuilder(provider)?.(starting.continuesCall);

        if (!call) {
          throw new Error(`Conversation ${conversation.id} stopped being a call while it started.`);
        }

        const { instructions, pace, script, targetRegion } = call;
        const { opening } = script.cues;
        return { instructions, opening, pace, targetLanguage: language, targetRegion };
      },
      chain,
      connection: { ...starting, userId },
      status: "prepared" as const,
    };
  });
}

type Attempt = { connectionId: string; provider: LiveCallProvider; userId: string };

/**
 * Moves a start on only while nothing ended it and `provider` still has it: an answer that comes
 * after another provider took over is dropped, with its session, which nobody can connect to.
 */
async function moveStart({
  connectionId,
  data,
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

    const conversation = await transaction.query.languageConversations.findFirst({
      where: { id: connection.conversationId },
    });

    if (
      connection.state !== "starting" ||
      connection.liveModel !== provider.model ||
      conversation?.status !== "ready" ||
      conversation.reviewRunId !== null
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
      await transaction
        .update(tables.languageConversations)
        .set({ liveModel: provider.model, startedAt: data.startedAt })
        .where(
          matching.languageConversations({ id: conversation.id, startedAt: { isNull: true } }),
        );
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
  prepared,
  ...offer
}: Pick<StartingLiveCall, "sdp" | "turns"> & {
  chain: LiveCallProvider[];
  prepared: Extract<Prepared, { status: "prepared" }>;
}): Promise<Connected | null> {
  if (!provider) {
    throw new Error("A live call started without a provider.");
  }

  const [next] = rest;
  const { id: connectionId, userId } = prepared.connection;
  const attempt = { connectionId, provider, userId };
  const signal = AbortSignal.timeout(next ? HAND_OVER_MS : LAST_ATTEMPT_MS);

  const opened = await safeAsync(() =>
    provider.open(
      {
        ...prepared.buildCall(provider),
        ...offer,
        signal,
        usage: { analytics: { contentScope: "personal", distinctId: userId }, runId: connectionId },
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

  return handedOver ? connectApp({ chain: rest, prepared, ...offer }) : null;
}

/**
 * Answers the app's one offer with whichever provider takes it, so the app never tries again itself.
 * Never once an app has an answer: a call that drops is a new reservation, from the top of the chain.
 */
export async function redeemLiveCallSdp({
  connectionId,
  conversationId,
  input,
  providers = LIVE_CALL_PROVIDERS,
}: {
  connectionId: string;
  conversationId: string;
  input: LiveCallSdpInput;
  providers?: readonly LiveCallProvider[];
}): Promise<RedeemLiveCallSdpResult> {
  const viewer = await getEntitlementViewer();

  if (!viewer) {
    return { status: "unauthorized" };
  }

  const prepared = await prepareCreation({
    connectionId,
    conversationId,
    isGuest: viewer.isGuest,
    organizationId: viewer.organizationId,
    providers,
    userId: viewer.userId,
  });

  if (prepared.status !== "prepared") {
    return prepared;
  }

  const connected = await safeAsync(() =>
    connectApp({
      chain: prepared.chain,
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
