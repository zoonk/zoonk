import { type AnalyticsPlatform } from "@zoonk/core/analytics/shared-properties";
import { type ContentAnalytics as GenerationAnalytics } from "@zoonk/core/library/generation/content-analytics";

export type ContentAnalytics = GenerationAnalytics & { platform?: AnalyticsPlatform | null };
