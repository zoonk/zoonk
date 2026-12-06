import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

export const spokenTakePathParamsSchema = z
  .object({ takeId: uuidSchema().meta({ description: "The `disputeId` of a graded take" }) })
  .meta({ id: "SpokenTakePathParams" });

/** The recording has no other fields. */
export const spokenTakeRecordingFieldsSchema = z.object({}).strict();

export const spokenTakeRecordingRequestSchema = z
  .object({
    audio: z
      .file()
      .meta({
        description:
          "The same recording that was graded, byte for byte: WebM (Opus) or MP4 and M4A (AAC), up to 2 MB and a minute",
      }),
  })
  .meta({ id: "SpokenTakeRecordingRequest" });
