import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";

export const releaseConfirmedSetupInputSchema = z
  .object({ goalIds: z.array(uuidSchema()).min(1) })
  .meta({ id: "ReleaseConfirmedSetupInput" });
