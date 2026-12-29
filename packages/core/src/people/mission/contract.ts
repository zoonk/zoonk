import { z } from "zod";

const PAGE_MISSION_STEPS = ["work", "line", "photo", "publish"] as const;

export type PageMissionStepKey = (typeof PAGE_MISSION_STEPS)[number];

export const pageMissionSchema = z
  .object({
    steps: z
      .array(
        z
          .object({
            isDone: z.boolean().meta({ description: "Their page has it now" }),
            key: z.enum(PAGE_MISSION_STEPS),
          })
          .meta({ id: "PageMissionStep" }),
      )
      .min(1)
      .meta({
        description:
          "In order: a job or a school, the line under their name, a photo of theirs, and publishing, which someone who isn't an adult yet doesn't have",
      }),
  })
  .meta({ description: "Filling one's own page, step by step", id: "PageMission" });

export type PageMission = z.infer<typeof pageMissionSchema>;

export const pageMissionResponseSchema = z
  .object({
    pageMission: pageMissionSchema
      .nullable()
      .meta({ description: "Null when there's nothing to offer, as on Today" }),
  })
  .meta({ id: "PageMissionResponse" });
