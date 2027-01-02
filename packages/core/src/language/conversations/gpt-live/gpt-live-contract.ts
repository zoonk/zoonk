import { z } from "zod";
import { conversationTurnsSchema } from "../../../live-calls/conversation-turn-contract";
import { liveCallScriptSchema } from "../../../live-calls/live-call-script-contract";
import { liveCallSdpInputSchema } from "../../../live-calls/live-call-setup-contract";
import { languageConversationSetupSchema } from "../conversation-contract";

/** What the first store apps (v2.13.0) read and send, kept as it was: they can't be changed. */

const cueSchema = z
  .object({
    channel: z
      .enum(["commentary", "instructions", "thinking"])
      .meta({ description: "The live session's context channel to append `text` on" }),
    text: z.string(),
  })
  .meta({ id: "GptLiveCue" });

const scriptSchema = z
  .object({
    cues: z
      .object({
        checkIn: cueSchema,
        goodbye: cueSchema,
        noBackend: cueSchema,
        opening: cueSchema,
        typedReply: cueSchema,
      })
      .meta({ id: "GptLiveCues" }),
    timing: liveCallScriptSchema.shape.timing
      .extend({ openingRetryMs: z.int().positive() })
      .meta({ id: "GptLiveTiming" }),
  })
  .meta({ id: "GptLiveScript" });

export const gptLiveSetupSchema = languageConversationSetupSchema
  .extend({ script: scriptSchema, voice: z.string() })
  .meta({ id: "GptLiveSetup" });

export type GptLiveSetup = z.infer<typeof gptLiveSetupSchema>;

export const gptLiveConnectInputSchema = z
  .strictObject({
    takeover: z
      .boolean()
      .optional()
      .meta({ description: "End the learner's call in another conversation first" }),
  })
  .meta({ id: "GptLiveConnectInput" });

export const gptLiveSdpInputSchema = z
  .strictObject({
    sdp: liveCallSdpInputSchema.shape.sdp,
    sessionConfig: z
      .object({
        providerOptions: z
          .object({ zoonk: z.object({ turns: conversationTurnsSchema.optional() }).optional() })
          .optional(),
      })
      .optional()
      .meta({ description: "Only the call so far is read: the server owns the configuration" }),
  })
  .meta({ id: "GptLiveSdpInput" });

export type GptLiveSdpInput = z.infer<typeof gptLiveSdpInputSchema>;

export const gptLiveSdpResponseSchema = z
  .object({ sdp: z.string(), sessionId: z.string() })
  .meta({ id: "GptLiveSdpResponse" });

export const gptLiveEndResponseSchema = z
  .object({
    endReason: z
      .enum(["learner", "deadline", "reconnect", "takeover", "completion", "refused", "failed"])
      .nullable()
      .meta({ description: "`deadline` when the server had already hung up at the deadline" }),
    status: z.literal("closed"),
  })
  .meta({ id: "GptLiveEndResponse" });

export type GptLiveEndResponse = z.infer<typeof gptLiveEndResponseSchema>;
