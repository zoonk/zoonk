import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

const MAX_PINNED_LESSONS = 9;

export const deepenTopicOperationSchema = z.object({
  anchorLessonId: uuidSchema(),
  kind: z.literal("deepenTopic"),
  lessonIds: z.array(uuidSchema()).max(MAX_PINNED_LESSONS),
  objective: z.string().min(1),
  redo: z.object({ minutes: z.int().positive() }).nullable(),
  requestId: uuidSchema(),
  skillId: uuidSchema(),
  write: z.int().min(0).max(1),
});

export type DeepenTopicOperation = z.infer<typeof deepenTopicOperationSchema>;
