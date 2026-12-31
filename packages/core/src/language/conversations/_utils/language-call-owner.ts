import "server-only";
import {
  type LanguageConversation,
  type SkillTest,
  type TransactionClient,
  db,
  matching,
  tables,
} from "@zoonk/db";
import { getStoredScript } from "@zoonk/utils/reading-script";
import { isUuid } from "@zoonk/utils/uuid";
import { type EntitlementViewer } from "../../../entitlements/_utils/entitlement-viewer";
import { connectedTalkSeconds } from "../../../live-calls/_utils/live-call-money";
import { type LiveCallOwner, type OwnedCall } from "../../../live-calls/live-call-owner";
import { readCallNote } from "../../../memory/call-fact";
import { type StartStudyBlockResult, startStudyBlock } from "../../../sessions/start-study-block";
import { readHeard, wasHeard } from "../../../skill-tests/heard-calls";
import { resumeClock } from "../../../skill-tests/resume-clock";
import { canTalk } from "../../../skill-tests/sitting-close";
import { holdTalk } from "../../../skill-tests/talk-charge";
import { inLearnerScript } from "../../reading-script/_utils/learner-script";
import { getReaderScript, loadReadingScripts } from "../../reading-script/_utils/reader-script";
import { getLiveCallBuilder } from "./conversation-view";
import { isPlusOnlyLiveCall } from "./live-call-plus";

const SECONDS_PER_MINUTE = 60;

/** A skill's test whose talk this conversation is; null for any other. */
type CallTest = Pick<SkillTest, "dueAt" | "finishedAt" | "heard" | "id" | "pausedAt"> | null;

type CallRow = LanguageConversation & { skillTest: CallTest };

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
  row: CallRow;
  transaction: TransactionClient;
  userId: string;
}): ReturnType<OwnedCall["prepareBrief"]> {
  const language = row.targetLanguage;

  const [learnerNote, scripts] = await Promise.all([
    readCallNote({ conversationId: row.id, now, transaction, userId }),
    getStoredScript(language) ? loadReadingScripts(userId, transaction) : {},
  ]);

  const readingScript = getReaderScript({ language, scripts });
  const isSkillTest = row.skillTest !== null;

  if (isSkillTest) {
    await holdTalk(transaction, { ...row, userId });
  }

  return ({ continuesCall, delegates }) => {
    const build = getBuilder({
      delegates,
      isSkillTest,
      learnerNote: isSkillTest ? undefined : learnerNote,
      readingScript,
      row,
    });

    const { instructions, pace, script, targetRegion } = build(continuesCall);

    return {
      instructions,
      opening: script.cues.opening,
      pace,
      spoken: { language, region: targetRegion },
    };
  };
}

/** A pass is public, so a test's talk counts only as our server heard it, and its minutes are held with the test. */
function toTestCall(
  { id: conversationId, minutes }: LanguageConversation,
  { test, userId }: { test: NonNullable<CallTest>; userId: string },
): Pick<OwnedCall, "heardOnly" | "money"> {
  return {
    heardOnly: {
      canTalk: ({ now, transaction }) =>
        canTalk(transaction, { conversationId, now, sitting: test, userId }),
      getTurns: () => readHeard(test.heard).turns,
      takeTime: async ({ connected, now, transaction }) => {
        const heard = connected.filter((call) => wasHeard(test.heard, call));
        const seconds = minutes * SECONDS_PER_MINUTE - connectedTalkSeconds(heard, now);

        if (seconds <= 0) {
          return null;
        }

        await resumeClock(transaction, test);
        return { reconnect: heard.length > 0, seconds };
      },
    },
    money: { holdId: null, payerId: null },
  };
}

function toOwnedCall(row: CallRow, userId: string): OwnedCall<StudyBlockRefusal> {
  const test = row.skillTest;

  return {
    ...(test && toTestCall(row, { test, userId })),
    afterItsTime: row.kind === "checkpoint" ? "ends" : "startsOver",
    beforeStart: () => startCheckpointBlock(row.studyBlockId),
    getScript: ({ continuesCall }) =>
      inLearnerScript(getBuilder({ row })(continuesCall).script, {
        fresh: true,
        language: row.targetLanguage,
        userId,
      }),
    isOpen: getLiveCallBuilder({ row }) !== null && row.reviewRunId === null && !test?.finishedAt,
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
        with: {
          skillTest: {
            columns: { dueAt: true, finishedAt: true, heard: true, id: true, pausedAt: true },
          },
        },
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
