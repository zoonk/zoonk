import "server-only";
import { type LiveCallConnection, eq, foundRow, tables } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { type EntitlementViewer } from "../entitlements/_utils/entitlement-viewer";
import { lockUsageForViewer } from "../entitlements/_utils/usage-lock";
import { unchanged, writeLearnerChange } from "../learner/_utils/write-learner-change";
import { type LiveCallProvider } from "./_utils/live-call-provider";
import { getLiveCallProvider, getProvidersFor, heardProviders } from "./_utils/live-call-providers";
import { refreshLiveCallViewer } from "./_utils/live-call-viewer";
import { abandonStart, openLiveCall } from "./_utils/open-live-call";
import { unusableReservation } from "./_utils/unusable-reservation";
import { type ConversationTurn } from "./conversation-turn-contract";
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
      getBrief: (provider: LiveCallProvider) => LiveCallBrief;
      chain: LiveCallProvider[];
      connection: OwnedLiveCallConnection;
      /** Set for a call that counts only for what our server heard: its talk so far. */
      heard: readonly ConversationTurn[] | null;
      status: "prepared";
    };

async function prepareCreation({
  canHear,
  connectionId,
  owner,
  providers,
  viewer: { isGuest, userId },
}: {
  /** Whether something of ours will hear the call. */
  canHear: boolean;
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

    if (!reservedHere || !call || (call.heardOnly && !canHear)) {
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

    const takers = call.heardOnly ? heardProviders(providers) : providers;
    const chain = takers.filter((provider) => provider.isAvailable());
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
      heard: call.heardOnly?.getTurns() ?? null,
      status: "prepared" as const,
    };
  });
}

export type RedeemLiveCallSdpInput = {
  connectionId: string;
  /**
   * Joins a call that counts only for what our server heard (`heardOnly`), before its app gets an
   * answer, so it never starts unheard. Without it, no such call can start.
   */
  hearCall?: ((input: { connectionId: string }) => Promise<unknown>) | null;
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
  hearCall = null,
  input,
  owner,
  providers = getProvidersFor(owner.purpose),
  viewer,
}: RedeemLiveCallSdpInput): Promise<RedeemLiveCallSdpResult> {
  const prepared = await prepareCreation({
    canHear: hearCall !== null,
    connectionId,
    owner,
    providers,
    viewer,
  });

  if (prepared.status !== "prepared") {
    return prepared;
  }

  const { chain, connection, getBrief, heard } = prepared;
  const soFar = heard ?? input.turns ?? [];

  const connected = await safeAsync(async () => {
    const opened = await openLiveCall({
      chain,
      connection,
      getBrief,
      owner,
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
