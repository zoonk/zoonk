import "server-only";
import { isLiveCallAvailable } from "@zoonk/ai/tasks/language/live-call-session";
import { getLiveConversationVoice } from "@zoonk/ai/tasks/language/live-conversation-models";
import { type LiveCallConnection, prisma } from "@zoonk/db";
import { MS_PER_SECOND } from "@zoonk/utils/date";
import { safeAsync } from "@zoonk/utils/error";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getAllowanceCacheTag } from "../../cache/tags";
import { claimLiveCallUsageForViewer } from "../../entitlements/_utils/claim-usage-for-viewer";
import { getEntitlementViewer } from "../../entitlements/_utils/entitlement-viewer";
import { type StartStudyBlockResult, startStudyBlock } from "../../sessions/start-study-block";
import { inLearnerScript } from "../reading-script/_utils/learner-script";
import { getLiveCallBuilder } from "./_utils/conversation-view";
import { endPreviousLiveCall } from "./_utils/end-previous-live-call";
import { getTalkEndsAt } from "./_utils/live-call-money";
import { isPlusOnlyLiveCall } from "./_utils/live-call-plus";
import { type LanguageConversationSetup } from "./conversation-contract";
import { endLiveCall } from "./end-live-call";
import { findOwnedConversation } from "./get-language-conversation";
import {
  type LanguageConversationConnectInput,
  type LiveCallDeadlineScheduler,
  type LiveCallRefusal,
} from "./live-call-contract";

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
  studyBlockId: string | null,
): Promise<Exclude<
  StartStudyBlockResult,
  { status: "needsChoice" | "preparing" | "ready" }
> | null> {
  if (!studyBlockId) {
    return null;
  }

  const block = await prisma.studySessionBlock.findUnique({ where: { id: studyBlockId } });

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

/** The deadline scheduler must start before returning the reservation; failure ends the reservation. */
export async function connectLanguageConversation({
  conversationId,
  input = {},
  scheduleDeadline,
}: {
  conversationId: string;
  input?: LanguageConversationConnectInput;
  scheduleDeadline: LiveCallDeadlineScheduler;
}): Promise<ConnectLanguageConversationResult> {
  const viewer = await getEntitlementViewer();

  if (!viewer) {
    return { status: "unauthorized" };
  }

  const owned = await findOwnedConversation({
    conversationId,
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

  if (!isLiveCallAvailable()) {
    return { status: "callsPaused" };
  }

  if (owned.row.studyBlockId) {
    const started = await startCheckpointBlock(owned.row.studyBlockId);

    if (started) {
      return started;
    }
  }

  const previous = await endPreviousLiveCall({
    conversationId,
    takeover: input.takeover,
    userId: viewer.userId,
  });

  if (previous) {
    return previous;
  }

  const result = await claimLiveCallUsageForViewer({ conversationId, now: new Date(), viewer });

  if (result.status !== "reserved") {
    return result;
  }

  const { connection } = result;
  revalidateCacheTags([getAllowanceCacheTag(viewer.userId)]);

  const scheduled = await safeAsync(() =>
    scheduleDeadline({ connectionId: connection.id, deadlineAt: connection.deadlineAt }),
  );

  if (scheduled.error) {
    await endLiveCall({ connectionId: connection.id, reason: "failed" });
    return { error: scheduled.error, status: "retryable" };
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
      sessionUrl: `/v1/language-conversations/${conversationId}/connections/${connection.id}/sdp`,
      voice: getLiveConversationVoice(owned.row.targetLanguage),
    },
    status: "ready",
  };
}
