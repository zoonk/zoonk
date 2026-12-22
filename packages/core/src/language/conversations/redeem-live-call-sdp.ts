import "server-only";
import { type LiveCallConnection } from "@zoonk/db";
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
import {
  type LiveCallProvider,
  type StartingLiveCall,
  geminiLive,
  getLiveCallProvider,
} from "./_utils/live-call-providers";
import { type LiveCallSdpInput } from "./conversation-contract";
import { endLiveCall } from "./end-live-call";

export type RedeemLiveCallSdpResult =
  | { sdp: string; sessionId: string; status: "ready" }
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
      call: Omit<StartingLiveCall, "sdp" | "turns">;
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
  provider,
  userId,
}: {
  connectionId: string;
  conversationId: string;
  isGuest: boolean;
  provider: LiveCallProvider;
  userId: string;
}): Promise<Prepared> {
  return writeLearnerChange<Prepared>({ userId }, async (transaction) => {
    await lockUsageForViewer({ transaction, userId });
    const now = new Date();

    const [connection, conversation, learnerNote] = await Promise.all([
      transaction.liveCallConnection.findFirst({
        where: { conversationId, id: connectionId, userId },
      }),
      transaction.languageConversation.findFirst({ where: { id: conversationId, userId } }),
      readCallNote({ conversationId, now, transaction, userId }),
    ]);

    const reservedHere =
      connection !== null && getLiveCallProvider(connection.liveModel) === provider;

    if (!reservedHere || !conversation) {
      return unchanged({ status: "notFound" as const });
    }

    const language = conversation.targetLanguage;
    const scripts = getStoredScript(language) ? await loadReadingScripts(userId, transaction) : {};
    const readingScript = getReaderScript({ language, scripts });

    const buildCall = getLiveCallBuilder({
      delegates: provider.delegates,
      learnerNote,
      readingScript,
      row: conversation,
    });

    if (!buildCall || conversation.reviewRunId !== null) {
      return unchanged({ status: "conversationEnded" as const });
    }

    const viewer = await refreshLiveCallViewer({ isGuest, now, transaction, userId });

    if (isPlusOnlyLiveCall(conversation) && viewer?.tier !== "plus") {
      return unchanged({ status: "plusRequired" as const });
    }

    if (!provider.isAvailable()) {
      return unchanged({ status: "callsPaused" as const });
    }

    const lockedAt = new Date();
    const unusable = unusableReservation({ connection, now: lockedAt });

    if (unusable) {
      return unchanged(unusable);
    }

    const starting = await transaction.liveCallConnection.update({
      data: { startedAt: provider.billsFromCreation ? lockedAt : null, state: "starting" },
      where: { id: connection.id },
    });

    const { instructions, pace, script, voice } = buildCall(starting.continuesCall);

    return {
      call: { instructions, opening: script.cues.opening, pace, targetLanguage: language, voice },
      connection: { ...starting, userId },
      status: "prepared" as const,
    };
  });
}

type StartingCall = { connectionId: string; userId: string };

/** Moves a start on only while nothing ended it: an unconnected session costs nothing, so it's left. */
async function moveStart({
  connectionId,
  data,
  model,
  userId,
}: StartingCall & {
  model: string;
  data: Partial<Pick<LiveCallConnection, "providerSessionId" | "startedAt" | "state">>;
}): Promise<boolean> {
  return writeLearnerChange<boolean>({ userId }, async (transaction) => {
    await lockUsageForViewer({ transaction, userId });

    const connection = await transaction.liveCallConnection.findUniqueOrThrow({
      where: { id: connectionId },
    });

    const conversation = await transaction.languageConversation.findUnique({
      where: { id: connection.conversationId },
    });

    if (
      connection.state !== "starting" ||
      conversation?.status !== "ready" ||
      conversation.reviewRunId !== null
    ) {
      return unchanged(false);
    }

    const { startedAt } = await transaction.liveCallConnection.update({
      data,
      where: { id: connection.id },
    });

    if (startedAt) {
      await transaction.languageConversation.updateMany({
        data: { liveModel: model, startedAt },
        where: { id: conversation.id, startedAt: null },
      });
    }

    return true;
  });
}

async function abandonStart({ connectionId }: Pick<StartingCall, "connectionId">) {
  const ended = await safeAsync(() => endLiveCall({ connectionId, reason: "failed" }));

  if (ended.error) {
    logWarning("[live-calls] A call that didn't start stays open until its deadline:", {
      connectionId,
      error: ended.error,
    });
  }
}

/** The provider's answer, or null when the call was ended while it was starting. */
async function connectApp({
  prepared,
  provider,
  sdp,
  turns,
}: { prepared: Extract<Prepared, { status: "prepared" }>; provider: LiveCallProvider } & Pick<
  StartingLiveCall,
  "sdp" | "turns"
>) {
  const { call, connection } = prepared;
  const start = { connectionId: connection.id, model: provider.model, userId: connection.userId };

  const answer = await provider.open({ ...call, sdp, turns }, (providerSessionId) =>
    moveStart({ ...start, data: { providerSessionId } }),
  );

  const live =
    answer &&
    (await moveStart({
      ...start,
      data: { startedAt: connection.startedAt ?? new Date(), state: "live" },
    }));

  return live ? answer : null;
}

export async function redeemLiveCallSdp({
  connectionId,
  conversationId,
  input,
  provider = geminiLive,
}: {
  connectionId: string;
  conversationId: string;
  input: LiveCallSdpInput;
  provider?: LiveCallProvider;
}): Promise<RedeemLiveCallSdpResult> {
  const viewer = await getEntitlementViewer();

  if (!viewer) {
    return { status: "unauthorized" };
  }

  const prepared = await prepareCreation({
    connectionId,
    conversationId,
    isGuest: viewer.isGuest,
    provider,
    userId: viewer.userId,
  });

  if (prepared.status !== "prepared") {
    return prepared;
  }

  const connected = await safeAsync(() =>
    connectApp({
      prepared,
      provider,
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
