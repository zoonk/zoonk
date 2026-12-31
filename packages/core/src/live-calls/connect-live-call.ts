import "server-only";
import { type LiveCallConnection, db } from "@zoonk/db";
import { MS_PER_SECOND } from "@zoonk/utils/date";
import { safeAsync } from "@zoonk/utils/error";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import { getAllowanceCacheTag } from "../cache/tags";
import { type EntitlementViewer, forSubject } from "../entitlements/_utils/entitlement-viewer";
import { claimLiveCall } from "./_utils/claim-live-call";
import { endPreviousLiveCall } from "./_utils/end-previous-live-call";
import { getTalkEndsAt } from "./_utils/live-call-money";
import { type LiveCallProvider } from "./_utils/live-call-provider";
import { getProvidersFor, heardProviders } from "./_utils/live-call-providers";
import { endLiveCall } from "./end-live-call";
import { type LiveCallDeadlineScheduler, type LiveCallRefusal } from "./live-call-contract";
import { type LiveCallOwner } from "./live-call-owner";
import { type LiveCallSetup } from "./live-call-setup-contract";

function getCallTimes(
  connection: Pick<LiveCallConnection, "createdAt" | "deadlineAt" | "heldSeconds">,
): Pick<LiveCallSetup, "seconds" | "talkSeconds"> {
  const now = Date.now();
  const secondsUntil = (at: number) => Math.max(1, Math.floor((at - now) / MS_PER_SECOND));

  return {
    seconds: secondsUntil(connection.deadlineAt.getTime()),
    talkSeconds: secondsUntil(getTalkEndsAt(connection)),
  };
}

async function scheduleEnd({
  connection,
  scheduleDeadline,
}: {
  connection: LiveCallConnection;
  scheduleDeadline: LiveCallDeadlineScheduler;
}): Promise<Error | null> {
  const { error } = await safeAsync(() =>
    scheduleDeadline({ connectionId: connection.id, deadlineAt: connection.deadlineAt }),
  );

  if (error) {
    await endLiveCall({ connectionId: connection.id, reason: "failed" });
  }

  return error;
}

export type ConnectLiveCallInput<Refusal = never> = {
  owner: LiveCallOwner<Refusal>;
  providers?: readonly LiveCallProvider[];
  /** Must start before the reservation is answered; its failure ends the reservation. */
  scheduleDeadline: LiveCallDeadlineScheduler;
  /** End this person's call elsewhere first, where its provider lets the server. */
  takeover?: boolean;
  viewer: EntitlementViewer;
};

/**
 * Reserves the call's time and money. Trusted callers only: `owner` and `viewer` are the signed-in
 * person's. Where the app then sends its offer is the caller's own address to add.
 */
export async function connectLiveCall<Refusal = never>({
  owner,
  providers = getProvidersFor(owner.purpose),
  scheduleDeadline,
  takeover = false,
  viewer,
}: ConnectLiveCallInput<Refusal>): Promise<
  LiveCallRefusal | Refusal | { setup: Omit<LiveCallSetup, "sessionUrl">; status: "ready" }
> {
  const call = await owner.load(db);

  if (!call) {
    return { status: "notFound" };
  }

  if (!call.isOpen) {
    return { status: "conversationEnded" };
  }

  const refused = call.refuse(await forSubject(db, viewer, call.subject));

  if (refused) {
    return refused;
  }

  const takers = call.heardOnly ? heardProviders(providers) : providers;
  const provider = takers.find((candidate) => candidate.isAvailable());

  if (!provider) {
    return { status: "callsPaused" };
  }

  const stopped = await call.beforeStart();

  if (stopped) {
    return stopped;
  }

  const previous = await endPreviousLiveCall({
    ownerId: owner.id,
    takeover,
    userId: viewer.userId,
  });

  if (previous) {
    return previous;
  }

  const result = await claimLiveCall({ now: new Date(), owner, provider, viewer });

  if (result.status !== "reserved") {
    return result;
  }

  const { connection } = result;
  revalidateCacheTags([getAllowanceCacheTag(viewer.userId)]);

  const error = await scheduleEnd({ connection, scheduleDeadline });

  if (error) {
    return { error, status: "retryable" };
  }

  return {
    setup: {
      ...getCallTimes(connection),
      connectionId: connection.id,
      continuesCall: connection.continuesCall,
      deadlineAt: connection.deadlineAt.toISOString(),
      script: await call.getScript({ continuesCall: connection.continuesCall }),
    },
    status: "ready",
  };
}
