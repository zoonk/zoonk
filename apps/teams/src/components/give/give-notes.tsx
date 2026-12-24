"use client";

import { useLanguageName } from "@/components/given/given-title";
import { BILL_CURRENCIES } from "@zoonk/company-prices/bill-currencies";
import { TEAM_PRICES } from "@zoonk/company-prices/team-amounts";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { formatMoney } from "@zoonk/utils/math-answer";
import {
  BanknoteIcon,
  ClockIcon,
  LanguagesIcon,
  type LucideIcon,
  UserCheckIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { type Preview } from "./use-preview";

const CENTS = 100;

function Note({ children, icon: Icon }: { children: React.ReactNode; icon: LucideIcon }) {
  return (
    <li className="flex items-start gap-2">
      <Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      <span>{children}</span>
    </li>
  );
}

/** About how much AI their practice uses, in the company's own money. Lessons already written add nothing. */
function PracticeNote({ currency, people, practice }: Preview) {
  const t = useExtracted();
  const locale = useAppLocale();
  const known = BILL_CURRENCIES.find((item) => item === currency);

  if (!practice || !known || people === 0) {
    return null;
  }

  const price = TEAM_PRICES[known][practice === "phone" ? "call" : "chat"];
  const amount = formatMoney({ currency: known, locale, value: (price * people) / CENTS });

  return (
    <Note icon={BanknoteIcon}>
      {practice === "phone"
        ? t({
            description:
              "What giving a course costs in AI, about. {amount} is money, such as $2.50.",
            message:
              "About {amount} of AI, for {count, plural, one {# practice call} other {# practice calls}}",
            values: { amount, count: people },
          })
        : t({
            description:
              "What giving a course costs in AI, about. {amount} is money, such as $2.50.",
            message:
              "About {amount} of AI, for {count, plural, one {# practice chat} other {# practice chats}}",
            values: { amount, count: people },
          })}
    </Note>
  );
}

/** What it does, said before anybody presses. */
export function GiveNotes({ hasDate, preview }: { hasDate: boolean; preview: Preview | null }) {
  const t = useExtracted();
  const nameOf = useLanguageName();
  const missing = preview?.languages.filter(({ isReady }) => !isReady) ?? [];

  return (
    <ul className="text-muted-foreground flex flex-col gap-3 text-sm empty:hidden">
      {hasDate && (
        <Note icon={ClockIcon}>
          {t({
            description: "Under a date for a training: the law counts it as paid work.",
            message: "It has a date, so it’s done in work time",
          })}
        </Note>
      )}
      {missing.map(({ language, people }) => (
        <Note icon={LanguagesIcon} key={language}>
          {t({
            description:
              "A course isn't written in a language some people read. {language} is that language.",
            message:
              "Not in {language} yet, which {count, plural, one {# person reads} other {# people read}}",
            values: { count: people, language: nameOf(language) },
          })}
        </Note>
      ))}
      {preview && preview.whoHaveIt > 0 && (
        <Note icon={UserCheckIcon}>
          {t({
            description: "People who already took a course, or are taking it.",
            message:
              "{count, plural, one {# person has it already} other {# people have it already}}",
            values: { count: preview.whoHaveIt },
          })}
        </Note>
      )}
      {preview && <PracticeNote {...preview} />}
    </ul>
  );
}
