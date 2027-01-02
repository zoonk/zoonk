import { z } from "zod";

const clipUrlSchema = z.string().nullable();

export const stepVoiceSchema = z
  .object({
    audioUrl: clipUrlSchema.meta({ description: "What the voice says as the screen opens" }),
    count: z
      .array(
        z.object({
          audioUrl: clipUrlSchema.meta({ description: "Says the number" }),
          height: z.number(),
          left: z.number(),
          text: z.string().meta({ description: "The number as it's said, such as `two`" }),
          top: z.number(),
          width: z.number(),
        }),
      )
      .optional()
      .meta({
        description:
          "Set when the screen's picture is things to count: the box each one has to itself, as shares of the picture's width and height, in the order they're counted. A child touches one and hears its number; the next one touched is the next number. Nothing is judged or sent",
      }),
    options: z
      .record(
        z.string(),
        z.object({
          audioUrl: clipUrlSchema.meta({ description: "The option's name, for when it's touched" }),
          reasonAudioUrl: clipUrlSchema.meta({ description: "Its `reason`, for after the check" }),
        }),
      )
      .optional()
      .meta({ description: "A question's options, by option id" }),
  })
  .optional()
  .meta({
    description:
      "Set when `content.heard` is: a lesson for children who don't read yet, whose text, options and reasons are said by these clips. Null for a line that has no clip yet",
  });
