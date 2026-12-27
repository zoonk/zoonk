import { z } from "zod";

const clipUrlSchema = z.string().nullable();

export const stepVoiceSchema = z
  .object({
    audioUrl: clipUrlSchema.meta({ description: "What the voice says as the screen opens" }),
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
