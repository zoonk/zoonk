import { z } from "zod";
import { MAX_CONVERSATION_TURNS, MAX_CONVERSATION_TURN_LENGTH } from "./conversation-turn-limits";

const conversationTurnSchema = z
  .object({
    speaker: z.enum(["learner", "character"]),
    text: z.string().trim().min(1).max(MAX_CONVERSATION_TURN_LENGTH),
  })
  .meta({ id: "LanguageConversationTurn" });

export const conversationTurnsSchema = z
  .array(conversationTurnSchema)
  .max(MAX_CONVERSATION_TURNS)
  .meta({ description: "What was said so far, in order, as the voice model transcribed it" });

export type ConversationTurn = z.infer<typeof conversationTurnsSchema>[number];
