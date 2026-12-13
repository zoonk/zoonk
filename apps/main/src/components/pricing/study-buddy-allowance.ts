import { getFeatureNames } from "@/components/marketing/marketing-names";
import { getExtracted } from "next-intl/server";

/**
 * The personal tutor's line on a plan, by its public name. A null limit means the free plan has no
 * cap of that length, so the sentence leaves it out.
 */
export async function getStudyBuddyAllowance({
  perDay,
  per30Days,
}: {
  perDay: number | null;
  per30Days: number | null;
}): Promise<string> {
  const [t, features] = await Promise.all([getExtracted(), getFeatureNames()]);
  const feature = features["personal-tutor"].name;

  if (perDay !== null && per30Days !== null) {
    return t(
      "{feature}: {count, plural, one {# message} other {# messages}} a day, up to {month} a month",
      { count: perDay, feature, month: String(per30Days) },
    );
  }

  if (perDay !== null) {
    return t("{feature}: {count, plural, one {# message} other {# messages}} a day", {
      count: perDay,
      feature,
    });
  }

  if (per30Days !== null) {
    return t("{feature}: up to {month, plural, one {# message} other {# messages}} a month", {
      feature,
      month: per30Days,
    });
  }

  return feature;
}
