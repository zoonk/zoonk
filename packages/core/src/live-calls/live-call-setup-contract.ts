import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { isWebRtcAudioOffer } from "./_utils/webrtc-offer";
import { conversationTurnsSchema } from "./conversation-turn-contract";
import { liveCallScriptSchema } from "./live-call-script-contract";

const MAX_SDP_LENGTH = 100_000;

export const liveCallSetupSchema = z.object({
  connectionId: uuidSchema(),
  continuesCall: z
    .boolean()
    .meta({
      description:
        "True when this connection continues the call's talk window after a drop: the call so far still stands, and its turns go with the SDP offer. False when it opens a new call",
    }),
  deadlineAt: z.iso.datetime().meta({ description: "When the call must be over" }),
  script: liveCallScriptSchema,
  seconds: z
    .int()
    .positive()
    .meta({
      description:
        "How long until the app must hang up, from when the answer arrived, whatever the device's clock says: the hard stop",
    }),
  sessionUrl: z.string(),
  talkSeconds: z
    .int()
    .positive()
    .meta({
      description:
        "The talk time left when the server answered: start ending the call this long after the answer arrived. `seconds` adds the wrap-up for the goodbye",
    }),
});

export type LiveCallSetup = z.infer<typeof liveCallSetupSchema>;

export const liveCallSdpInputSchema = z
  .strictObject({
    sdp: z
      .string()
      .min(1)
      .max(MAX_SDP_LENGTH)
      .refine(isWebRtcAudioOffer, { error: "Expected a WebRTC offer with an audio section" })
      .meta({ description: "The browser's WebRTC SDP offer, with an audio section" }),
    turns: conversationTurnsSchema
      .optional()
      .meta({
        description:
          "The call so far, when the connection continues it (`continuesCall`): the character carries on from it. Ignored otherwise",
      }),
  })
  .meta({ id: "LiveCallSdpInput" });

export type LiveCallSdpInput = z.infer<typeof liveCallSdpInputSchema>;

export const liveCallSdpResponseSchema = z
  .object({
    protocol: z
      .enum(["gemini-live", "gpt-live"])
      .meta({
        description:
          "What the model that took the call speaks on its `events` data channel. Any call can get either, so an app reads both",
      }),
    sdp: z.string(),
  })
  .meta({ id: "LiveCallSdpResponse" });

export type LiveCallSdpResponse = z.infer<typeof liveCallSdpResponseSchema>;
/** Every voice our web app speaks with. GPT Realtime takes only calls no published app makes. */
export const liveCallAnswerSchema = z.object({
  protocol: z.enum(["gemini-live", "gpt-live", "gpt-realtime"]),
  sdp: z.string(),
});

export type LiveCallProtocol = z.infer<typeof liveCallAnswerSchema>["protocol"];
