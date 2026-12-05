import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { conversationTurnsSchema } from "./conversation-contract";
import { liveCallCueSchema } from "./live-call-script-contract";

export const languageConversationObjectiveCheckInputSchema = z
  .object({
    connectionId: uuidSchema().meta({
      description: "The live connection the learner is talking on",
    }),
    turns: conversationTurnsSchema,
  })
  .strict()
  .meta({ id: "LanguageConversationObjectiveCheckInput" });

export type LanguageConversationObjectiveCheckInput = z.infer<
  typeof languageConversationObjectiveCheckInputSchema
>;

export const languageConversationObjectiveCheckSchema = z
  .object({
    goodbye: z
      .boolean()
      .meta({
        description:
          "This check read the transcript sent and found it ending with the learner and the character saying goodbye to each other: end the call without a goodbye cue, unless the learner spoke or typed after sending it. False when it found none or read nothing new",
      }),
    objectivesMet: z
      .array(z.string())
      .meta({ description: "Labels of every objective the learner has achieved so far" }),
    progress: liveCallCueSchema
      .nullable()
      .meta({
        description:
          "Tell the character what the learner achieved, and once every objective is met to ask nothing new. Send it once the learner speaks or sends a typed reply, never into their silence, which the character would answer aloud, and drop it when the goodbye cue goes. Null when this check found nothing new or a goodbye",
      }),
  })
  .meta({ id: "LanguageConversationObjectiveCheck" });

export type LanguageConversationObjectiveCheck = z.infer<
  typeof languageConversationObjectiveCheckSchema
>;
