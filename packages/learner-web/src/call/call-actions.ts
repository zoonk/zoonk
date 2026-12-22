"use server";

import {
  type CallPreparation,
  callPageSchema,
  callPreparationSchema,
} from "@zoonk/core/language/conversations/call-page-contract";
import { languageConversationStartInputSchema } from "@zoonk/core/language/conversations/conversation-contract";
import { getLanguageConversation } from "@zoonk/core/language/conversations/get-language-conversation";
import { startLanguageConversation } from "@zoonk/core/language/conversations/start-language-conversation";
import { getString } from "@zoonk/utils/json";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { readConnectionRefusal } from "../conversation/connection-refusal";
import { postAsLearner } from "../lib/api/learner-api";
import { logRefusedInput } from "../lib/refused-input";

export async function prepareCallAction(body: Unchecked<CallPreparation>) {
  const input = callPreparationSchema.safeParse(body);

  if (!input.success) {
    await logRefusedInput("prepareCallAction", input.error);
    return { status: "failed" } as const;
  }

  const response = await postAsLearner({ body: input.data, path: "/v1/call-page" });

  if (!response.ok) {
    const refusal = readConnectionRefusal(response.json);

    if (refusal.status === "limit") {
      return refusal;
    }

    return {
      status:
        refusal.status === "callsPaused" || refusal.status === "plusRequired"
          ? refusal.status
          : "failed",
    } as const;
  }

  const generationId = getString(response.json, "generationId");

  if (generationId) {
    return { generationId, status: "writing" } as const;
  }

  return { status: callPageSchema.safeParse(response.json).success ? "ready" : "failed" } as const;
}

export async function startCallAction(request: unknown) {
  const input = languageConversationStartInputSchema.safeParse(request);

  if (!input.success) {
    await logRefusedInput("startCallAction", input.error);
    return { status: "failed" } as const;
  }

  const started = await startLanguageConversation(input.data);

  if (started.status === "limitReached") {
    const { availableAt, period, tier } = started.limit;

    return {
      limit: { availableAt: availableAt?.toISOString(), period, tier },
      status: "limit",
    } as const;
  }

  if (started.status === "plusRequired" || started.status === "callsPaused") {
    return { status: started.status } as const;
  }

  if (started.status !== "ready") {
    return { status: "changed" } as const;
  }

  const view = await getLanguageConversation(started.conversationId);
  return view.status === "ready" ? view : ({ status: "failed" } as const);
}
