import "server-only";
import { type LiveCallConnection, eq, foundRow, tables } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { getStoredScript } from "@zoonk/utils/reading-script";
import {
  type EntitlementViewer,
  getEntitlementViewer,
} from "../../entitlements/_utils/entitlement-viewer";
import { refreshLiveCallViewer } from "../../entitlements/_utils/live-call-viewer";
import { lockUsageForViewer } from "../../entitlements/_utils/usage-lock";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { readCallNote } from "../../memory/call-fact";
import { readHeard } from "../../skill-tests/heard-calls";
import { pauseClock } from "../../skill-tests/pause-clock";
import { holdTalk } from "../../skill-tests/talk-charge";
import { getReaderScript, loadReadingScripts } from "../reading-script/_utils/reader-script";
import { getLiveCallBuilder } from "./_utils/conversation-view";
import { isOurFailure } from "./_utils/is-our-failure";
import { isPlusOnlyLiveCall } from "./_utils/live-call-plus";
import { type LiveCallProvider, type StartingLiveCall } from "./_utils/live-call-provider";
import {
  LIVE_CALL_PROVIDERS,
  getLiveCallProvider,
  heardProviders,
} from "./_utils/live-call-providers";
import { abandonStart, openLiveCall } from "./_utils/open-live-call";
import { unusableReservation } from "./_utils/unusable-reservation";
import { type LiveCallProtocol, type LiveCallSdpInput } from "./conversation-contract";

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
      /** Set for a skill's test: the call so far, as our server heard it. */
      heard: StartingLiveCall["turns"] | null;
      status: "prepared";
    };

async function prepareCreation({
  connectionId,
  conversationId,
  isGuest,
  organizationId,
  providers,
  takesTests,
  userId,
}: {
  connectionId: string;
  conversationId: string;
  isGuest: boolean;
  /** The company whose site the call starts on. */
  organizationId?: string;
  providers: readonly LiveCallProvider[];
  takesTests: boolean;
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
        with: { skillTest: { columns: { finishedAt: true, heard: true } } },
      }),
      readCallNote({ conversationId, now, transaction, userId }),
    ]);

    const reservedHere =
      connection && providers.includes(getLiveCallProvider(connection.liveModel));

    if (!reservedHere || !conversation || (conversation.skillTest && !takesTests)) {
      return unchanged({ status: "notFound" as const });
    }

    const test = conversation.skillTest;

    if (test?.finishedAt) {
      return unchanged({ status: "conversationEnded" as const });
    }

    const language = conversation.targetLanguage;
    const scripts = getStoredScript(language) ? await loadReadingScripts(userId, transaction) : {};
    const readingScript = getReaderScript({ language, scripts });

    const getBuilder = ({ delegates }: Pick<LiveCallProvider, "delegates">) =>
      getLiveCallBuilder({
        delegates,
        isSkillTest: Boolean(test),
        learnerNote: test ? undefined : learnerNote,
        readingScript,
        row: conversation,
      });

    const takers = test ? heardProviders(providers) : providers;
    const chain = takers.filter((provider) => provider.isAvailable());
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

    if (test) {
      await holdTalk(transaction, { ...conversation, userId });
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
      heard: test && readHeard(test.heard).turns,
      status: "prepared" as const,
    };
  });
}

type RedeemInput = {
  connectionId: string;
  conversationId: string;
  /**
   * Joins a skill's test call from our server, before its app gets an answer. Null where no test's
   * call can start.
   */
  hearCall: ((input: { connectionId: string }) => Promise<unknown>) | null;
  input: LiveCallSdpInput;
  providers?: readonly LiveCallProvider[];
};

/** A skill's test is only ever graded on what our server heard, so its call never starts unheard. */
async function redeemFor({
  connectionId,
  conversationId,
  hearCall,
  input,
  providers = LIVE_CALL_PROVIDERS,
  viewer,
}: RedeemInput & { viewer: EntitlementViewer }): Promise<RedeemLiveCallSdpResult> {
  const prepared = await prepareCreation({
    connectionId,
    conversationId,
    isGuest: viewer.isGuest,
    organizationId: viewer.organizationId,
    providers,
    takesTests: hearCall !== null,
    userId: viewer.userId,
  });

  if (prepared.status !== "prepared") {
    return prepared;
  }

  const { chain, connection, heard } = prepared;
  const soFar = heard ?? input.turns ?? [];

  const connected = await safeAsync(async () => {
    const opened = await openLiveCall({
      buildCall: prepared.buildCall,
      chain,
      connection,
      sdp: input.sdp,
      turns: connection.continuesCall ? soFar : [],
    });

    if (opened && heard) {
      await hearCall?.({ connectionId });
    }

    return opened;
  });

  if (connected.data) {
    return { ...connected.data, status: "ready" };
  }

  await abandonStart({ connectionId });

  return connected.error
    ? { error: connected.error, status: "retryable" }
    : { status: "previousConnectionClosing" };
}

/**
 * Answers the app's one offer with whichever provider takes it, so the app never tries again itself.
 * Never once an app has an answer: a call that drops is a new reservation, from the top of the chain.
 */
export async function redeemLiveCallSdp(input: RedeemInput): Promise<RedeemLiveCallSdpResult> {
  const viewer = await getEntitlementViewer();

  if (!viewer) {
    return { status: "unauthorized" };
  }

  const since = new Date();
  const result = await redeemFor({ ...input, viewer });

  if (
    result.status === "callsPaused" ||
    (result.status === "retryable" && isOurFailure(result.error))
  ) {
    await pauseClock({ conversationId: input.conversationId, since, userId: viewer.userId });
  }

  return result;
}
