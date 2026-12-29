import "server-only";
import { type LiveCallConnection, db } from "@zoonk/db";
import { MS_PER_SECOND } from "@zoonk/utils/date";
import { safeAsync } from "@zoonk/utils/error";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getAllowanceCacheTag } from "../../cache/tags";
import { claimLiveCallUsageForViewer } from "../../entitlements/_utils/claim-usage-for-viewer";
import {
  type EntitlementViewer,
  getEntitlementViewer,
} from "../../entitlements/_utils/entitlement-viewer";
import { type StartStudyBlockResult, startStudyBlock } from "../../sessions/start-study-block";
import { pauseClock } from "../../skill-tests/pause-clock";
import { inLearnerScript } from "../reading-script/_utils/learner-script";
import { getLiveCallBuilder } from "./_utils/conversation-view";
import { endPreviousLiveCall } from "./_utils/end-previous-live-call";
import { getTalkEndsAt } from "./_utils/live-call-money";
import { isPlusOnlyLiveCall } from "./_utils/live-call-plus";
import { type LiveCallProvider } from "./_utils/live-call-provider";
import { LIVE_CALL_PROVIDERS, heardProviders } from "./_utils/live-call-providers";
import { type LanguageConversationSetup } from "./conversation-contract";
import { endLiveCall } from "./end-live-call";
import { findOwnedConversation } from "./get-language-conversation";
import { type LiveCallDeadlineScheduler, type LiveCallRefusal } from "./live-call-contract";

function getCallTimes(
  connection: Pick<LiveCallConnection, "createdAt" | "deadlineAt" | "heldSeconds">,
): Pick<LanguageConversationSetup, "seconds" | "talkSeconds"> {
  const now = Date.now();
  const secondsUntil = (at: number) => Math.max(1, Math.floor((at - now) / MS_PER_SECOND));

  return {
    seconds: secondsUntil(connection.deadlineAt.getTime()),
    talkSeconds: secondsUntil(getTalkEndsAt(connection)),
  };
}

export type ConnectLanguageConversationResult =
  | LiveCallRefusal
  | Exclude<StartStudyBlockResult, { status: "needsChoice" | "preparing" | "ready" }>
  | { setup: LanguageConversationSetup; status: "ready" };

async function startCheckpointBlock(
  studyBlockId: string,
): Promise<Exclude<
  StartStudyBlockResult,
  { status: "needsChoice" | "preparing" | "ready" }
> | null> {
  const block = await db.query.studySessionBlocks.findFirst({ where: { id: studyBlockId } });

  if (!block) {
    return { status: "notFound" };
  }

  const started = await startStudyBlock({
    blockId: studyBlockId,
    input: {},
    sessionId: block.sessionId,
  });

  if (started.status === "preparing" || started.status === "needsChoice") {
    throw new Error(`Language checkpoint ${studyBlockId} was treated as a scheduled mock.`);
  }

  return started.status === "ready" ? null : started;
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

type ConnectInput = {
  conversationId: string;
  providers?: readonly LiveCallProvider[];
  scheduleDeadline: LiveCallDeadlineScheduler;
  /** End the learner's call in another conversation first, where its provider lets the server. */
  takeover?: boolean;
};

/** The deadline scheduler must start before returning the reservation; failure ends the reservation. */
async function connectFor({
  conversationId,
  providers = LIVE_CALL_PROVIDERS,
  scheduleDeadline,
  takeover = false,
  viewer,
}: ConnectInput & { viewer: EntitlementViewer }): Promise<ConnectLanguageConversationResult> {
  const owned = await findOwnedConversation({
    conversationId,
    inTest: true,
    organizationId: viewer.organizationId,
    userId: viewer.userId,
  });

  if (!owned) {
    return { status: "notFound" };
  }

  const buildCall = getLiveCallBuilder({ row: owned.row });

  if (!buildCall || owned.row.reviewRunId !== null) {
    return { status: "conversationEnded" };
  }

  if (isPlusOnlyLiveCall(owned.row) && viewer.tier !== "plus") {
    return { status: "plusRequired" };
  }

  const takers = owned.isTest ? heardProviders(providers) : providers;
  const provider = takers.find((candidate) => candidate.isAvailable());

  if (!provider) {
    return { status: "callsPaused" };
  }

  if (owned.row.studyBlockId) {
    const started = await startCheckpointBlock(owned.row.studyBlockId);

    if (started) {
      return started;
    }
  }

  const previous = await endPreviousLiveCall({ conversationId, takeover, userId: viewer.userId });

  if (previous) {
    return previous;
  }

  const result = await claimLiveCallUsageForViewer({
    conversationId,
    now: new Date(),
    provider,
    viewer,
  });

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
      script: await inLearnerScript(buildCall(connection.continuesCall).script, {
        fresh: true,
        language: owned.row.targetLanguage,
        userId: viewer.userId,
      }),
      sessionUrl: `/v1/language-conversations/${conversationId}/calls/${connection.id}/sdp`,
    },
    status: "ready",
  };
}

export async function connectLanguageConversation(
  input: ConnectInput,
): Promise<ConnectLanguageConversationResult> {
  const viewer = await getEntitlementViewer();

  if (!viewer) {
    return { status: "unauthorized" };
  }

  const since = new Date();
  const result = await connectFor({ ...input, viewer });

  if (result.status === "callsPaused" || result.status === "retryable") {
    await pauseClock({ conversationId: input.conversationId, since, userId: viewer.userId });
  }

  return result;
}
