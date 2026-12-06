import "server-only";
import { prisma } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { readBlockPayload } from "../../sessions/block-payload";
import { type CheckpointKind } from "../../sessions/brain-power";
import { getSession } from "../../users/get-session";
import { inLearnerScript } from "../reading-script/_utils/learner-script";
import { withConversationAccess } from "./_utils/conversation-access";
import { conversationLearnerText } from "./_utils/conversation-script";
import { type ConversationRow, toConversationView } from "./_utils/conversation-view";
import { type LanguageConversationView } from "./conversation-contract";

export type OwnedConversation = {
  checkpointKind: CheckpointKind;
  row: ConversationRow;
  settledBrainPower?: number;
  weeklyActivity?: LanguageConversationView["weeklyActivity"];
};

export async function findOwnedConversation({
  conversationId,
  userId,
}: {
  conversationId: string;
  userId: string;
}): Promise<OwnedConversation | null> {
  if (!isUuid(conversationId)) {
    return null;
  }

  const found = await prisma.languageConversation.findFirst({
    include: { chapter: { select: { id: true, title: true } }, studyBlock: true },
    where: { id: conversationId, userId },
  });

  if (!found) {
    return null;
  }

  const { studyBlock, ...row } = found;
  const checkpoint = studyBlock ? readBlockPayload(studyBlock).checkpoint : null;

  return {
    checkpointKind: checkpoint?.kind ?? "boss",
    row,
    settledBrainPower: studyBlock?.status === "completed" ? studyBlock.brainPower : undefined,
    weeklyActivity: checkpoint?.weeklyActivity === "conversation" ? "conversation" : undefined,
  };
}

export type LanguageConversationResult =
  | { conversation: LanguageConversationView; status: "ready" }
  | { status: "notFound" | "unauthorized" };

export async function getLanguageConversation(
  conversationId: string,
): Promise<LanguageConversationResult> {
  const session = await getSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  const owned = await findOwnedConversation({ conversationId, userId: session.user.id });

  const conversation = await withConversationAccess(
    owned ? toConversationView(owned) : null,
    owned?.row.studyBlockId,
  );

  if (!conversation) {
    return { status: "notFound" };
  }

  return {
    conversation: await inLearnerScript(conversation, {
      language: conversation.targetLanguage,
      learnerText: conversationLearnerText,
      userId: session.user.id,
    }),
    status: "ready",
  };
}
