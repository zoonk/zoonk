import "server-only";
import { findRunningMockId } from "../../../exams/mocks/_utils/running-mock";
import { findPlus } from "../../../plus/find-plus";
import { type LanguageConversationView } from "../conversation-contract";
import { toConversationView } from "./conversation-view";
import { isPlusOnlyLiveCall } from "./live-call-plus";

type OwnedCall = Parameters<typeof toConversationView>[0];

async function isLocked({
  conversation,
  row: { goalId, studyBlockId, targetLanguage: language },
  userId,
}: {
  conversation: LanguageConversationView;
  row: OwnedCall["row"];
  userId: string;
}) {
  return (
    isPlusOnlyLiveCall({ ...conversation, studyBlockId }) &&
    (conversation.status === "ready" || conversation.kind === "checkpoint") &&
    (await findPlus({ now: new Date(), subject: { goalId, language }, userId })) === null
  );
}

/** A mock's speaking task is part of its sitting until the sitting ends. */
function findTaskSitting({ row, userId }: { row: OwnedCall["row"]; userId: string }) {
  return row.kind === "examSpeaking" && row.status === "completed" && row.sectionId
    ? findRunningMockId({ match: { speakingSectionId: row.sectionId }, userId })
    : Promise.resolve(null);
}

/**
 * Internal: `userId` owns `owned`, from an authenticated core boundary. The call as its owner reads
 * it on every route: locked without Plus where it needs it, and without its grades while it's a
 * task of a mock still running. The result itself stays, so an installed app that predates
 * `runningMockId` shows a finished task with no estimate rather than offering to call again.
 */
export async function deliverConversationView({
  owned,
  userId,
}: {
  owned: OwnedCall | null;
  userId: string;
}): Promise<LanguageConversationView | null> {
  const conversation = owned ? toConversationView(owned) : null;

  if (!owned || !conversation) {
    return null;
  }

  const [locked, runningMockId] = await Promise.all([
    isLocked({ conversation, row: owned.row, userId }),
    findTaskSitting({ row: owned.row, userId }),
  ]);

  return {
    ...conversation,
    locked,
    result:
      runningMockId && conversation.result
        ? { ...conversation.result, feedback: null }
        : conversation.result,
    runningMockId,
  };
}
