"use client";

import { type CertificateFacts } from "@zoonk/core/certificates/certificate-contract";
import { getLanguageName } from "@zoonk/utils/languages";
import { useExtracted } from "next-intl";
import { useFormatIsoDate } from "../_utils/iso-date";
import { useAppLocale } from "../_utils/locale";
import { useFormatDuration } from "../_utils/time-format";
import { useLanguageNameInSentence } from "../_utils/use-language-name";
import { useLevelName } from "../course/use-level-name";

const MINUTES_PER_HOUR = 60;

type NamedFacts = Pick<
  CertificateFacts,
  "courseLevel" | "kind" | "level" | "targetLanguage" | "title"
>;

/** The plan's estimate, so it's shown rounded: whole hours past the first one. */
export function roundStudyMinutes(minutes: number): number {
  return minutes < MINUTES_PER_HOUR
    ? minutes
    : Math.round(minutes / MINUTES_PER_HOUR) * MINUTES_PER_HOUR;
}

function useLanguageName() {
  const locale = useAppLocale();

  return (targetLanguage: string | null) =>
    targetLanguage ? getLanguageName({ targetLanguage, userLanguage: locale }) : "";
}

/**
 * A course's title, with its level for a level's certificate ("Python · Beginner"), or the language
 * and its level ("Spanish B1"), in the viewer's language.
 */
export function useCertificateName() {
  const t = useExtracted();
  const languageName = useLanguageName();
  const levelName = useLevelName();

  return (facts: NamedFacts): string => {
    if (facts.kind === "course" && facts.courseLevel) {
      return t({
        description:
          "A course level's certificate name, such as \"Python · Beginner\": the course's title, then the level's name.",
        message: "{course} · {level}",
        values: { course: facts.title ?? "", level: levelName(facts.courseLevel) },
      });
    }

    if (facts.kind === "course") {
      return facts.title ?? "";
    }

    return t({
      description:
        '[joined-parts] A language and a CEFR level, such as "Spanish B1": a certificate\'s name.',
      message: "{language} {level}",
      values: { language: languageName(facts.targetLanguage), level: facts.level ?? "" },
    });
  };
}

/**
 * A list row's two parts: the course or the language with its level, and a course's level, which
 * goes on the row's second line so the name never wraps around a separator.
 */
export function useCertificateRowName() {
  const certificateName = useCertificateName();
  const levelName = useLevelName();

  return (facts: NamedFacts): { level: string | null; name: string } =>
    facts.kind === "course" && facts.courseLevel
      ? { level: levelName(facts.courseLevel), name: facts.title ?? "" }
      : { level: null, name: certificateName(facts) };
}

/** "~41 hr", "~45 min": the public certificate's way. One a school gave counted them, so it says them whole. */
export function useStudyTime() {
  const formatDuration = useFormatDuration();

  return ({ minutes, school }: { minutes: number } & Pick<CertificateFacts, "school">): string =>
    school ? formatDuration(minutes) : `~${formatDuration(roundStudyMinutes(minutes))}`;
}

export function useCertificateDate() {
  const formatDate = useFormatIsoDate();

  return {
    long: (isoDate: string) => formatDate(isoDate, "sentence", { year: "always" }),
    month: (isoDate: string) => formatDate(isoDate, "sentenceMonth", { year: "always" }),
    short: (isoDate: string) => formatDate(isoDate, "row", { year: "always" }),
  };
}

/** The sentence a reader checks: the page's title and every picture's alt text. */
export function useCertificateSentence() {
  const t = useExtracted();
  const certificateName = useCertificateName();
  const languageName = useLanguageNameInSentence();

  return (facts: NamedFacts & Pick<CertificateFacts, "recipientName">): string => {
    const name = facts.recipientName;
    const level = facts.level ?? "";
    const language = languageName(facts.targetLanguage);
    const certificate = certificateName(facts);

    if (facts.kind === "languageLevel") {
      return name
        ? t("{name} completed level {level} in {language}", { language, level, name })
        : t("Level {level} in {language}, completed on Zoonk", { language, level });
    }

    return name
      ? t("{name} completed {course}", { course: certificate, name })
      : t("{course}, completed on Zoonk", { course: certificate });
  };
}
