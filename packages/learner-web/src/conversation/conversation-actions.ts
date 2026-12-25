"use server";

import {
  type CompletedLanguageConversation,
  type LanguageConversationObjectiveCheck,
  completedLanguageConversationSchema,
  languageConversationCompletionInputSchema,
  languageConversationObjectiveCheckInputSchema,
  languageConversationObjectiveCheckSchema,
  languageConversationSetupSchema,
} from "@zoonk/core/language/conversations/conversation-contract";
import { type ConversationConnection } from "@zoonk/learn/language/conversation/conversation-screen";
import { getString, isJsonObject } from "@zoonk/utils/json";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { isUuid } from "@zoonk/utils/uuid";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { routing } from "../i18n/routing";
import { postAsLearner } from "../lib/api/learner-api";
import { logRefusedInput } from "../lib/refused-input";
import { readConnectionRefusal } from "./connection-refusal";

const connectSchema = z.object({ conversationId: uuidSchema(), locale: z.enum(routing.locales) });

/** Reserves through the API, which settles the call even when this browser vanishes. */
export async function connectConversationAction(
  input: Unchecked<{ conversationId: string; locale: string }>,
): Promise<ConversationConnection> {
  const parsed = connectSchema.safeParse(input);

  if (!parsed.success) {
    await logRefusedInput("connectConversationAction", parsed.error);
    return { status: "failed" };
  }

  const { conversationId, locale } = parsed.data;

  const response = await postAsLearner({
    path: `/v1/language-conversations/${conversationId}/calls`,
  });

  if (!response.ok) {
    return readConnectionRefusal(response.json);
  }

  const setup = languageConversationSetupSchema.safeParse(response.json);

  if (!setup.success) {
    await logRefusedInput("connectConversationAction", setup.error);
    return { status: "failed" };
  }

  const prefix = locale === routing.defaultLocale ? "" : `/${locale}`;

  return {
    setup: {
      ...setup.data,
      sessionUrl: `${prefix}/conversation/${conversationId}/live-session/${setup.data.connectionId}`,
    },
    status: "ready",
  };
}

export async function endConversationConnectionAction(
  conversationId: Unchecked<string>,
  connectionId: Unchecked<string>,
): Promise<boolean> {
  if (!isUuid(conversationId) || !isUuid(connectionId)) {
    return false;
  }

  const response = await postAsLearner({
    path: `/v1/language-conversations/${conversationId}/calls/${connectionId}/end`,
  });

  return response.ok;
}

export async function checkObjectivesAction(
  conversationId: Unchecked<string>,
  input: unknown,
): Promise<LanguageConversationObjectiveCheck | null> {
  const parsed = languageConversationObjectiveCheckInputSchema.safeParse(input);

  if (!parsed.success || !isUuid(conversationId)) {
    await logRefusedInput("checkObjectivesAction", parsed.error);
    return null;
  }

  const response = await postAsLearner({
    body: parsed.data,
    path: `/v1/language-conversations/${conversationId}/objective-checks`,
  });

  const result = response.ok
    ? languageConversationObjectiveCheckSchema.safeParse(response.json)
    : null;

  return result?.success ? result.data : null;
}

export async function completeConversationAction(
  conversationId: Unchecked<string>,
  input: unknown,
): Promise<
  | { conversation: CompletedLanguageConversation; status: "completed" }
  | { status: "ended" | "failed" }
> {
  const parsed = languageConversationCompletionInputSchema.safeParse(input);

  if (!parsed.success || !isUuid(conversationId)) {
    await logRefusedInput("completeConversationAction", parsed.error);
    return { status: "failed" };
  }

  const response = await postAsLearner({
    body: parsed.data,
    path: `/v1/language-conversations/${conversationId}/completions`,
  });

  if (!response.ok) {
    const error = isJsonObject(response.json) ? response.json.error : null;
    const code = getString(error, "code");

    if (code === "CONVERSATION_ENDED") {
      return { status: "ended" };
    }

    return { status: "failed" };
  }

  const result = completedLanguageConversationSchema.safeParse(response.json);

  if (!result.success) {
    await logRefusedInput("completeConversationAction", result.error);
    return { status: "failed" };
  }

  // The API's write can't reach the exam, unit, allowance and progress pages the browser keeps.
  // Revalidating any path drops them all; this route's own leaves the server's other pages cached.
  revalidatePath("/[lang]/(player)/conversation/[conversationId]", "page");
  return { conversation: result.data, status: "completed" };
}
