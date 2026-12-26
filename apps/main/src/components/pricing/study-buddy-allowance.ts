import { getFeatureNames } from "@/components/marketing/marketing-names";
import { getExtracted } from "next-intl/server";

/** The personal tutor's line on the free plan, by its public name. */
export async function getStudyBuddyAllowance({
  perDay,
  per30Days,
}: {
  perDay: number;
  per30Days: number;
}): Promise<string> {
  const [t, features] = await Promise.all([getExtracted(), getFeatureNames()]);
  const feature = features["personal-tutor"].name;

  return t(
    "{feature}: {count, plural, one {# message} other {# messages}} a day, up to {month} a month",
    { count: perDay, feature, month: String(per30Days) },
  );
}
