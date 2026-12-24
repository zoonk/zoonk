import { getTotalDuration } from "@/lib/public/total-duration";
import { type CertificateFacts } from "@zoonk/core/certificates/certificate-contract";
import { parseCefrScore } from "@zoonk/utils/cefr";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { formatDuration } from "@zoonk/utils/duration";
import { getNumberFormatter } from "@zoonk/utils/localized-number";

const SECONDS_PER_MINUTE = 60;
const MINUTES_PER_HOUR = 60;
const MAX_TOPICS = 6;

/** `completedOn` is the learner's own day, so it's read at UTC midnight and no time zone moves it. */
export function formatCertificateDate({
  isoDate,
  locale,
}: {
  isoDate: string;
  locale: string;
}): string {
  return formatIsoDate({ isoDate, locale, role: "sentence", today: isoDate, year: "always" });
}

/** The plan's estimate, rounded the way the catalog rounds course lengths: whole hours past one. */
function roundStudyMinutes(minutes: number): number {
  const duration = getTotalDuration(Math.round(minutes));
  return "hours" in duration ? duration.hours * MINUTES_PER_HOUR : duration.minutes;
}

type StudyTime = Pick<CertificateFacts, "school"> & { locale: string; minutes: number };

/**
 * "~41 hr": the one way a certificate writes its study time, in its facts and on its post. One a school gave
 * counted it, so it says it whole.
 */
export function formatStudyTime({ locale, minutes, school }: StudyTime): string {
  if (school) {
    return formatDuration({ locale, totalSeconds: minutes * SECONDS_PER_MINUTE });
  }

  return `~${formatDuration({ locale, totalSeconds: roundStudyMinutes(minutes) * SECONDS_PER_MINUTE })}`;
}

/** The post's study stat as a big number and a small unit: "~41" and "hr", as `formatStudyTime` writes it. */
export function getStudyTimeStat({ locale, minutes, school }: StudyTime): {
  unit: string;
  value: string;
} {
  const parts = /^(?<value>~?\d+)\s*(?<unit>.*)$/u.exec(
    formatStudyTime({ locale, minutes, school }),
  )?.groups;

  return { unit: parts?.unit ?? "", value: parts?.value ?? "" };
}

export function formatCount({ count, locale }: { count: number; locale: string }): string {
  return getNumberFormatter(locale, {}).format(count);
}

type StudyCounts = Pick<CertificateFacts, "lessonsStudied" | "lessonsTestedOut" | "minutes">;

function getShownCount(count: number | null): number | null {
  return count === 0 ? null : count;
}

/** A certificate never states a zero: a count or study time of 0 is left out, as an unknown one is. */
export function getShownStudyCounts(facts: StudyCounts): StudyCounts {
  return {
    lessonsStudied: getShownCount(facts.lessonsStudied),
    lessonsTestedOut: getShownCount(facts.lessonsTestedOut),
    minutes: getShownCount(facts.minutes),
  };
}

export function getShownTopics(topics: readonly string[]): string[] {
  return topics.slice(0, MAX_TOPICS);
}

const HALF_STEPS_PER_BAND = 2;

/** The ladder's cells to fill, two per band from A1: a level fills through its whole band. */
export function getLadderFill(level: CertificateFacts["level"]) {
  const score = parseCefrScore(level);
  return score === null ? 0 : (score + 1) * HALF_STEPS_PER_BAND;
}
