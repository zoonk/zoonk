import "server-only";
import { db } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { readReadingScripts } from "../../learner/facts/reading-scripts";
import { readBlockPayload } from "../../sessions/block-payload";
import { type CheckpointKind } from "../../sessions/brain-power";
import { getLearnerSession } from "../../users/get-session";
import { inReaderScript } from "../reading-script/_utils/in-reader-script";
import { getReaderScript } from "../reading-script/_utils/reader-script";
import { deliverConversationView } from "./_utils/conversation-access";
import { type ConversationRow } from "./_utils/conversation-view";
import { type LanguageConversationView } from "./conversation-contract";

export type OwnedConversation = {
  checkpointKind: CheckpointKind;
  /** The call of a skill's test. */
  isTest: boolean;
  row: ConversationRow;
  settledBrainPower?: number;
};

export async function findOwnedConversation({
  inTest = false,
  conversationId,
  organizationId,
  userId,
}: {
  /** Finds a skill test's own call too, which only its sitting shows. */
  inTest?: boolean;
  conversationId: string;
  organizationId?: string;
  userId: string;
}): Promise<OwnedConversation | null> {
  if (!isUuid(conversationId)) {
    return null;
  }

  const found = await db.query.languageConversations.findFirst({
    where: {
      ...(inTest ? {} : { skillTest: false }),
      id: conversationId,
      ...(organizationId && { goal: { organizationId } }),
      userId,
    },
    with: {
      chapter: { columns: { id: true, title: true } },
      skillTest: { columns: { id: true } },
      studyBlock: true,
    },
  });

  if (!found) {
    return null;
  }

  const { skillTest, studyBlock, ...row } = found;
  const checkpoint = studyBlock ? readBlockPayload(studyBlock).checkpoint : null;

  return {
    checkpointKind: checkpoint?.kind ?? "boss",
    isTest: Boolean(skillTest),
    row,
    settledBrainPower: studyBlock?.status === "completed" ? studyBlock.brainPower : undefined,
  };
}

export async function readConversation({
  owned,
  userId,
}: {
  owned: OwnedConversation | null;
  userId: string;
}): Promise<LanguageConversationView | null> {
  const conversation = await deliverConversationView({ owned, userId });

  if (!conversation) {
    return null;
  }

  const { targetLanguage } = conversation;

  const readingScript = getReaderScript({
    language: targetLanguage,
    scripts: await readReadingScripts(userId),
  });

  return inReaderScript(
    { ...conversation, readingScript },
    { language: targetLanguage, script: readingScript },
  );
}

export type LanguageConversationResult =
  | { conversation: LanguageConversationView; status: "ready" }
  | { status: "notFound" | "unauthorized" };

export async function getLanguageConversation(
  conversationId: string,
): Promise<LanguageConversationResult> {
  const session = await getLearnerSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  const userId = session.user.id;

  const owned = await findOwnedConversation({
    conversationId,
    organizationId: session.site?.organizationId,
    userId,
  });

  const conversation = await readConversation({ owned, userId });
  return conversation ? { conversation, status: "ready" } : { status: "notFound" };
}
