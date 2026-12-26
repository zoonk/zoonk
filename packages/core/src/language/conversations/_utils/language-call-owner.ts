import "server-only";
import { type LanguageConversation, type TransactionClient, db, matching, tables } from "@zoonk/db";
import { getStoredScript } from "@zoonk/utils/reading-script";
import { isUuid } from "@zoonk/utils/uuid";
import { type EntitlementViewer } from "../../../entitlements/_utils/entitlement-viewer";
import { type LiveCallOwner, type OwnedCall } from "../../../live-calls/live-call-owner";
import { readCallNote } from "../../../memory/call-fact";
import { type StartStudyBlockResult, startStudyBlock } from "../../../sessions/start-study-block";
import { inLearnerScript } from "../../reading-script/_utils/learner-script";
import { getReaderScript, loadReadingScripts } from "../../reading-script/_utils/reader-script";
import { getLiveCallBuilder } from "./conversation-view";
import { isPlusOnlyLiveCall } from "./live-call-plus";

export type StudyBlockRefusal = Exclude<
  StartStudyBlockResult,
  { status: "needsChoice" | "preparing" | "ready" }
>;

async function startCheckpointBlock(
  studyBlockId: string | null,
): Promise<StudyBlockRefusal | null> {
  if (!studyBlockId) {
    return null;
  }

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

function getBuilder(params: Parameters<typeof getLiveCallBuilder>[0]) {
  const build = getLiveCallBuilder(params);

  if (!build) {
    throw new Error("A conversation stopped being a call while it started.");
  }

  return build;
}

async function prepareBrief({
  now,
  row,
  transaction,
  userId,
}: {
  now: Date;
  row: LanguageConversation;
  transaction: TransactionClient;
  userId: string;
}): ReturnType<OwnedCall["prepareBrief"]> {
  const language = row.targetLanguage;

  const [learnerNote, scripts] = await Promise.all([
    readCallNote({ conversationId: row.id, now, transaction, userId }),
    getStoredScript(language) ? loadReadingScripts(userId, transaction) : {},
  ]);

  const readingScript = getReaderScript({ language, scripts });

  return ({ continuesCall, delegates }) => {
    const build = getBuilder({ delegates, learnerNote, readingScript, row });
    const { instructions, pace, script, targetRegion } = build(continuesCall);

    return {
      instructions,
      opening: script.cues.opening,
      pace,
      spoken: { language, region: targetRegion },
    };
  };
}

function toOwnedCall(row: LanguageConversation, userId: string): OwnedCall<StudyBlockRefusal> {
  return {
    afterItsTime: row.kind === "checkpoint" ? "ends" : "startsOver",
    beforeStart: () => startCheckpointBlock(row.studyBlockId),
    getScript: ({ continuesCall }) =>
      inLearnerScript(getBuilder({ row })(continuesCall).script, {
        fresh: true,
        language: row.targetLanguage,
        userId,
      }),
    isOpen: getLiveCallBuilder({ row }) !== null && row.reviewRunId === null,
    minutes: row.minutes,
    prepareBrief: ({ now, transaction }) => prepareBrief({ now, row, transaction, userId }),
    refuse: ({ tier }) =>
      isPlusOnlyLiveCall(row) && tier !== "plus" ? { status: "plusRequired" } : null,
    subject: { goalId: row.goalId, language: row.targetLanguage },
  };
}

/** `viewer` comes from the request's session, which the caller checked. */
export function getLanguageCallOwner({
  conversationId,
  viewer: { organizationId, userId },
}: {
  conversationId: string;
  viewer: Pick<EntitlementViewer, "organizationId" | "userId">;
}): LiveCallOwner<StudyBlockRefusal> {
  return {
    id: conversationId,
    load: async (client) => {
      if (!isUuid(conversationId)) {
        return null;
      }

      const row = await client.query.languageConversations.findFirst({
        where: { id: conversationId, ...(organizationId && { goal: { organizationId } }), userId },
      });

      return row ? toOwnedCall(row, userId) : null;
    },
    onLive: async ({ liveModel, startedAt, transaction }) => {
      await transaction
        .update(tables.languageConversations)
        .set({ liveModel, startedAt })
        .where(matching.languageConversations({ id: conversationId, startedAt: { isNull: true } }));
    },
    purpose: "language",
  };
}
