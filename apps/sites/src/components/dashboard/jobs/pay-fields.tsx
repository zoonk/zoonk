"use client";

import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Input } from "@zoonk/ui/components/input";
import { NativeSelect } from "@zoonk/ui/components/native-select";
import { getContentCurrency, getLanguageCountry } from "@zoonk/utils/countries";
import { useExtracted } from "next-intl";
import { type JobWords } from "./job-words";

const PERIODS = ["hour", "month", "year"] as const;

function toAmount(typed: string): number | null {
  const amount = Number(typed);
  return typed.trim() === "" || Number.isNaN(amount) || amount <= 0 ? null : amount;
}

const CURRENCIES = Intl.supportedValuesOf("currency");

export function PayFields({
  edit,
  words,
}: {
  edit: (change: Partial<JobWords>) => void;
  words: JobWords;
}) {
  const t = useExtracted();
  const country = getLanguageCountry(useAppLocale()) ?? "US";
  const currency = words.payCurrency ?? getContentCurrency(country) ?? "USD";
  const period = words.payPeriod ?? "year";

  // The pay is one fact, so whatever changes of it is sent with the rest, and replaces its words.
  const change = (part: Partial<JobWords>) =>
    edit({
      pay: null,
      payCurrency: currency,
      payMax: words.payMax,
      payMin: words.payMin,
      payPeriod: period,
      ...part,
    });

  const least = t({ description: "The least a job pays.", message: "Pay, from" });
  const most = t({ description: "The most a job pays.", message: "Pay, up to" });

  return (
    <>
      <NativeSelect
        aria-label={t("Currency")}
        onChange={(event) => change({ payCurrency: event.target.value })}
        value={currency}
      >
        {CURRENCIES.map((code) => (
          <option key={code}>{code}</option>
        ))}
      </NativeSelect>
      <Input
        aria-label={least}
        className="w-28"
        inputMode="decimal"
        min={0}
        onChange={(event) => change({ payMin: toAmount(event.target.value) })}
        type="number"
        value={words.payMin ?? ""}
      />
      <span aria-hidden="true" className="bg-muted-foreground h-px w-2" />
      <Input
        aria-label={most}
        className="w-28"
        inputMode="decimal"
        min={0}
        onChange={(event) => change({ payMax: toAmount(event.target.value) })}
        type="number"
        value={words.payMax ?? ""}
      />
      <NativeSelect
        aria-label={t({
          description: "What a job's pay is for: an hour, a month or a year.",
          message: "Paid by",
        })}
        onChange={(event) =>
          change({ payPeriod: PERIODS.find((one) => one === event.target.value) ?? period })
        }
        value={period}
      >
        <option value="hour">{t("Hour")}</option>
        <option value="month">{t("Month")}</option>
        <option value="year">{t("Year")}</option>
      </NativeSelect>
    </>
  );
}
