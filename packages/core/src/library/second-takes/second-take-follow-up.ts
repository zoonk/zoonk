import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

export const writeSecondTakeInputSchema = z.object({
  /** The company whose course teaches the skill; absent for Zoonk's library. */
  contentOwner: z.object({ organizationId: uuidSchema(), teamOnly: z.boolean() }).optional(),
  skillId: uuidSchema(),
  userId: uuidSchema(),
});
