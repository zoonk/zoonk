"use server";

import { logRefusedInput } from "@/lib/refused-input";
import { languageConversationStartInputSchema } from "@zoonk/core/language/conversations/conversation-contract";
import { getLanguageConversation } from "@zoonk/core/language/conversations/get-language-conversation";
import {
  type StartLanguageConversationResult,
  startLanguageConversation,
} from "@zoonk/core/language/conversations/start-language-conversation";

const CHANGED = new Set<StartLanguageConversationResult["status"]>([
  "blockFinished",
  "earlierFirst",
  "notFound",
  "notLanguage",
  "preparing",
  "unauthorized",
]);

/**
 * Only `failed` is worth another try. The intro shows only once the call is written, so one that
 * isn't any more reads the page again, which then offers to write it.
 */
export async function startCheckpointCallAction(blockId: string) {
  const input = languageConversationStartInputSchema.safeParse({ blockId, kind: "checkpoint" });

  if (!input.success) {
    logRefusedInput("startCheckpointCallAction", input.error);
    return { status: "failed" } as const;
  }

  const started = await startLanguageConversation(input.data);

  if (started.status === "plusRequired") {
    return { status: started.status } as const;
  }

  if (CHANGED.has(started.status)) {
    return { status: "changed" } as const;
  }

  if (started.status !== "ready") {
    return { status: "failed" } as const;
  }

  const view = await getLanguageConversation(started.conversationId);
  return view.status === "ready" ? view : ({ status: "failed" } as const);
}
