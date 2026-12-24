import "server-only";
import { prisma } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { readBlockPayload } from "../../sessions/block-payload";
import { type CheckpointKind } from "../../sessions/brain-power";
import { getLearnerSession } from "../../users/get-session";
import { inLearnerScript } from "../reading-script/_utils/learner-script";
import { deliverConversationView } from "./_utils/conversation-access";
import { conversationLearnerText } from "./_utils/conversation-script";
import { type ConversationRow } from "./_utils/conversation-view";
import { type LanguageConversationView } from "./conversation-contract";

export type OwnedConversation = {
  checkpointKind: CheckpointKind;
  row: ConversationRow;
  settledBrainPower?: number;
};

export async function findOwnedConversation({
  conversationId,
  organizationId,
  userId,
}: {
  conversationId: string;
  organizationId?: string;
  userId: string;
}): Promise<OwnedConversation | null> {
  if (!isUuid(conversationId)) {
    return null;
  }

  const found = await prisma.orm.public.LanguageConversation.where({ id: conversationId, userId })
    .with((calls) => organizationId && calls.where((call) => call.goal.some({ organizationId })))
    .include("chapter", (chapter) => chapter.select("id", "title"))
    .include("studyBlock")
    .first();

  if (!found) {
    return null;
  }

  const { studyBlock, ...row } = found;
  const checkpoint = studyBlock ? readBlockPayload(studyBlock).checkpoint : null;

  return {
    checkpointKind: checkpoint?.kind ?? "boss",
    row,
    settledBrainPower: studyBlock?.status === "completed" ? studyBlock.brainPower : undefined,
  };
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

  const conversation = await deliverConversationView({ owned, userId });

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
