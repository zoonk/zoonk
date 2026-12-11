import { BELT_COLORS_ORDER } from "@zoonk/utils/belt-level";
import { z } from "zod";

/** Mock results persist reached levels so later reads can celebrate the same achievement. */
export const reachedSchema = z.object({
  energy: z
    .int()
    .nullable()
    .meta({ description: "The tenth of Energy its answers reached going up (60, 80, 100)" }),
  level: z
    .object({
      brainPower: z
        .int()
        .nonnegative()
        .meta({ description: "Total Brain Power at this level crossing" }),
      color: z.enum(BELT_COLORS_ORDER),
      level: z.int().min(0),
    })
    .nullable()
    .meta({ description: "The belt level its Brain Power reached, the day's bonus included" }),
});
