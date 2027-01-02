import { z } from "zod";

const millisecondsSchema = z.int().positive();

export const liveCallScriptSchema = z
  .object({
    cues: z
      .object({
        checkIn: z.string(),
        goodbye: z.string(),
        lastReply: z.string(),
        opening: z.string(),
        typedReply: z.string(),
      })
      .meta({
        description:
          "Text the app sends as the learner's input, which the character answers aloud. `opening` once the session starts. `lastReply` makes the character's answer to the learner's next words its goodbye, so it isn't sent alone: it reaches the model while the learner answers, or with their typed reply. `goodbye` has the character say goodbye when the learner stays quiet. `checkIn` once in a silence episode. `typedReply` sends a typed reply as itself followed by the reply as a JSON string literal (`typedReply + JSON.stringify(reply)`)",
        id: "LiveCallCues",
      }),
    timing: z
      .object({
        answerWaitMs: millisecondsSchema.meta({
          description:
            "Once the talk time is over and the character stopped, how long to wait for the learner before sending `cues.goodbye`",
        }),
        characterQuietMs: millisecondsSchema.meta({
          description: "The character counts as talking until this long after its last transcript",
        }),
        checkInMs: millisecondsSchema.meta({
          description: "How far into a silence episode `cues.checkIn` is sent",
        }),
        goodbyeQuietMs: millisecondsSchema.meta({
          description:
            "Hang up once the goodbye was said and nothing (character transcript, learner speech or typing) happened for this long, or once no words (a character or learner transcript, typing or a sent reply) came for twice `answerWaitMs`, so a noisy microphone can't hold the call open",
        }),
        goodbyeRetryMs: millisecondsSchema.meta({
          description:
            "Send the goodbye once more when no character transcript arrived and nothing happened for this long after the learner gave up the floor",
        }),
        quietGoodbyeMs: millisecondsSchema.meta({
          description: "How far into a silence episode the call ends with `cues.goodbye`",
        }),
        quietHintMs: millisecondsSchema.meta({
          description:
            "How far into a silence episode it counts as the learner taking their time, not as a drop",
        }),
      })
      .meta({ id: "LiveCallTiming" }),
    wrapUp: z
      .object({
        goodbyeMs: millisecondsSchema.meta({
          description:
            "How long the character's goodbye takes, from the learner's last word to its own. Twice this long before the call's `seconds` run out, a goodbye still not said needs the learner's audio stopped, since the character answers once it hears them stop",
        }),
        roundMs: millisecondsSchema
          .nullable()
          .meta({
            description:
              "The least a round takes: the learner's answer and the character's next question. The call's own rounds, averaged, or the first one so far, count when they're longer. `cues.lastReply` is due once the talk time left can't hold one more round and `goodbyeMs`. Null when only the end of the talk time makes it due, as in an exam",
          }),
      })
      .meta({ id: "LiveCallWrapUp" }),
  })
  .meta({
    description: "What the app tells the live session during the call, and when",
    id: "LiveCallScript",
  });

export type LiveCallScript = z.infer<typeof liveCallScriptSchema>;
