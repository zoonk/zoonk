import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { levelTestOutLevelSchema } from "../language/level-test/level-test-contract";

export const lessonPlacementOfferSchema = z.discriminatedUnion("kind", [
  z.object({ goalId: uuidSchema(), kind: z.literal("quick") }),
  z.object({
    goalId: uuidSchema(),
    kind: z.literal("levelTestOut"),
    level: levelTestOutLevelSchema,
  }),
]);
