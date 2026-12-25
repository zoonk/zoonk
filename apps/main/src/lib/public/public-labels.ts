import { type CourseLevel } from "@zoonk/db";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { formatDuration } from "@zoonk/utils/duration";
import { getExtracted } from "next-intl/server";
import { MINUTES_PER_HOUR, roundTotalMinutes } from "./total-duration";

const SECONDS_PER_MINUTE = 60;

export async function getTotalDurationLabel(totalMinutes: number): Promise<string> {
  const locale = await getAppLocale();
  const minutes = roundTotalMinutes(totalMinutes);
  const label = formatDuration({ locale, totalSeconds: minutes * SECONDS_PER_MINUTE });

  return minutes < MINUTES_PER_HOUR ? label : `~${label}`;
}

/** Read once: looking each up on its own would run the translations inside `Promise.all`. */
export async function getLevelLabels({
  audience,
  locale,
}: { audience?: string | null; locale?: string } = {}): Promise<Record<CourseLevel, string>> {
  const t = await getExtracted(locale === undefined ? undefined : { locale });

  return {
    advanced: t("Advanced"),
    // A course for professionals starts from its field's essentials, never as a beginner's.
    beginner:
      audience === "practitioner"
        ? t({
            description:
              "Name of the first level of a course written for people who work in its field, such as doctors, where Beginner would read wrong",
            message: "Essentials",
          })
        : t("Beginner"),
    intermediate: t("Intermediate"),
    overview: t("Overview"),
  };
}
