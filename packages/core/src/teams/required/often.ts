import { z } from "zod";
import { type Clock } from "../../requirements/clocks";

/**
 * What stands behind how often a law's training comes around. Only `silent` is a law that says nothing: `notRead`
 * is us not knowing, and no screen may show one for the other.
 */
export const oftenSchema = z.enum([
  "companysChoice",
  "notRead",
  "says",
  "silent",
]) satisfies z.ZodType<Clock["often"]>;
