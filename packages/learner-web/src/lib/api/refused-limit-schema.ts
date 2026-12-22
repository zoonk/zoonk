import { USAGE_PERIODS } from "@zoonk/core/entitlements/contract";
import { z } from "zod";
import { REFUSED_LIMIT_TIERS } from "./refused-limit";

export const refusedLimitSchema = z.object({
  availableAt: z.string().nullish(),
  period: z.enum(USAGE_PERIODS),
  resource: z.string(),
  tier: z.enum(REFUSED_LIMIT_TIERS),
});
