"use client";

import { type BrandOpeningPay, type BrandOpeningView } from "@zoonk/core/brands/openings/contract";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { getLanguageNameInSentence } from "@zoonk/utils/languages";
import { getFormattingLocale } from "@zoonk/utils/locale";
import { useExtracted } from "next-intl";
import { ProfileLink } from "../profile/profile-facts";

/** “€58,000–72,000”: the currency once, on the side this language writes it. */
function formatRange({
  format,
  max,
  min,
}: {
  format: Intl.NumberFormat;
  max: number;
  min: number;
}) {
  const parts = format.formatToParts(min);
  const isFirst = parts.findIndex(({ type }) => type === "currency") <= 0;

  const bare = (amount: number) =>
    format
      .formatToParts(amount)
      .filter(({ type }) => type !== "currency")
      .map(({ value }) => value)
      .join("")
      .trim();

  return isFirst ? `${format.format(min)}–${bare(max)}` : `${bare(min)}–${format.format(max)}`;
}

function formatAmounts({ locale, pay }: { locale: string; pay: BrandOpeningPay }): string | null {
  const { currency, max, min } = pay;

  if (min === null || max === null || currency === null) {
    return null;
  }

  const format = new Intl.NumberFormat(getFormattingLocale(locale), {
    currency,
    minimumFractionDigits: Number.isInteger(min) && Number.isInteger(max) ? 0 : 2,
    style: "currency",
  });

  return min === max ? format.format(min) : formatRange({ format, max, min });
}

/** The amounts as the reader's language writes them, or the company's own words without them. */
export function JobPay({ pay }: { pay: BrandOpeningPay }) {
  const t = useExtracted();
  const locale = useAppLocale();
  const amounts = formatAmounts({ locale, pay });

  if (amounts === null) {
    return pay.words;
  }

  const values = { amounts };

  switch (pay.period) {
    case "hour":
      return t({
        description: "What a job pays. {amounts} is money, one amount or from one to another.",
        message: "{amounts} an hour",
        values,
      });
    case "month":
      return t({
        description:
          "[pay] What a job pays. {amounts} is money, one amount or from one to another.",
        message: "{amounts} a month",
        values,
      });
    case "year":
      return t({
        description: "What a job pays. {amounts} is money, one amount or from one to another.",
        message: "{amounts} a year",
        values,
      });
    case null:
      return amounts;
    default:
      return pay.period satisfies never;
  }
}

// copied-on-purpose: a change's review reads the same words on the server, where no hook runs.
export function useEmploymentNames(): Record<NonNullable<BrandOpeningView["employment"]>, string> {
  const t = useExtracted();

  return {
    contract: t({ description: "[employment] A job for a freelancer.", message: "Contract" }),
    fullTime: t({ description: "[employment] A job's hours.", message: "Full time" }),
    internship: t({ description: "[employment] A kind of job.", message: "Internship" }),
    partTime: t({ description: "[employment] A job's hours.", message: "Part time" }),
    temporary: t({ description: "[employment] A job that ends.", message: "Temporary" }),
  };
}

export function useWorkModeNames(): Record<NonNullable<BrandOpeningView["workMode"]>, string> {
  const t = useExtracted();

  return {
    hybrid: t({ description: "[work-mode] Some days at home.", message: "Hybrid" }),
    onSite: t({ description: "[work-mode] At the company's place.", message: "On site" }),
    remote: t({ description: "[work-mode] From home.", message: "Remote" }),
  };
}

/** The quiet row under a job's title. What the posting doesn't say isn't there. */
export function JobFacts({
  job: { applyUrl, employment, language, pay, places, workMode, writtenIn },
}: {
  job: BrandOpeningView;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const employments = useEmploymentNames();
  const workModes = useWorkModeNames();
  const where = places.flatMap(({ place }) => place ?? []).join(" · ");
  const isTranslated = writtenIn !== null && language !== null && language !== writtenIn;

  return (
    <>
      {where && <span>{where}</span>}
      {workMode && <span>{workModes[workMode]}</span>}
      {employment && <span>{employments[employment]}</span>}
      {pay && (
        <span>
          <JobPay pay={pay} />
        </span>
      )}
      {isTranslated && (
        <ProfileLink href={applyUrl}>
          <span className="decoration-foreground/25 underline underline-offset-4">
            {t({
              description:
                "On a company's job shown in the reader's language: opens it as the company wrote it. {language} is a language's name.",
              message: "Posted in {language}",
              values: {
                language: getLanguageNameInSentence({
                  targetLanguage: writtenIn,
                  userLanguage: locale,
                }),
              },
            })}
          </span>
        </ProfileLink>
      )}
    </>
  );
}
