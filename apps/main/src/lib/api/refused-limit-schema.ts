import { USAGE_PERIODS } from "@zoonk/core/entitlements/contract";
import { REFUSED_LIMIT_TIERS } from "@zoonk/learner-web/lib/api/refused-limit";
import { z } from "zod";

export const refusedLimitSchema = z.object({
  availableAt: z.string().nullish(),
  period: z.enum(USAGE_PERIODS),
  resource: z.string(),
  tier: z.enum(REFUSED_LIMIT_TIERS),
});
