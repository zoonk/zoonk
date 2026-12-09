import { z } from "zod";

export const mockSectionPaceSchema = z
  .object({
    essaySeconds: z
      .number()
      .min(0)
      .meta({
        description:
          "An essay's share of the section's clock when it shares the clock with questions; 0 without essays",
      }),
    questionSeconds: z
      .number()
      .positive()
      .meta({ description: "Each question's even share of what the clock leaves them" }),
    startedAt: z.iso.datetime().meta({ description: "When the section's clock started" }),
  })
  .nullable()
  .meta({
    description:
      "An even pace through the section, to compare against the answers given so far; null for a listening or speaking section, one with a clock on each question, and one with only essays",
  });
