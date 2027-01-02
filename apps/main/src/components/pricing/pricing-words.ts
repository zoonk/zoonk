import { getFreePlanLimits } from "@zoonk/core/entitlements/plan-limits";
import { getExtracted } from "next-intl/server";

/** Each plan's name and what it holds in a line, as its card and the pricing share card show them. */
export async function getPlanSummaries(locale?: string) {
  const t = await getExtracted(locale === undefined ? undefined : { locale });
  const limits = getFreePlanLimits();

  return {
    free: {
      name: t({ description: "[plan-name] The free plan's name.", message: "Free" }),
      summary: t(
        "{goals, plural, one {# goal} other {# goals}} · {lessons, plural, one {# lesson} other {# lessons}} a month",
        { goals: limits.activeGoals ?? 0, lessons: limits.lessonsPer30Days ?? 0 },
      ),
    },
    plus: { name: t("Plus"), summary: t("Every goal · every lesson") },
  };
}

/** The page's name above its heading, and the pricing share card's title beside both plans. */
export async function getPricingName(locale?: string) {
  const t = await getExtracted(locale === undefined ? undefined : { locale });
  return t("Pricing");
}
