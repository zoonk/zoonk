import { z } from "zod";

export const planDeepeningSchema = z.object({
  anchorLessonId: z.string(),
  donorLessonIds: z.array(z.string()),
  id: z.string(),
  lessonIds: z.array(z.string()),
  objective: z.string(),
  skillId: z.string(),
  write: z.boolean(),
});

export type PlanDeepening = z.infer<typeof planDeepeningSchema>;
