"use client";

import { setLanguageAction } from "@/lib/dashboard/settings-actions";
import { BRAND_PRICES } from "@zoonk/brand-prices/amounts";
import { useEstimatedPrice } from "@zoonk/brand-prices/price-lines";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowLeading,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { LanguageFlag } from "@zoonk/ui/components/language-flag";
import { Switch } from "@zoonk/ui/components/switch";
import { safeAsync } from "@zoonk/utils/error";
import { getLanguageName } from "@zoonk/utils/languages";
import { SUPPORTED_LOCALES, type SupportedLocale } from "@zoonk/utils/locale";
import { useExtracted } from "next-intl";
import { useOptimistic, useTransition } from "react";
import { useDashboard } from "../dashboard-context";

/**
 * The languages a company's page is offered in. The one it was made in always stays. Switching on one
 * it never had translates the page's own few words, at the price beside it, never a lesson.
 */
export function LanguageSwitches({
  asked,
  enabled,
  written,
}: {
  asked: { language: string; people: number }[];
  /** The first is the main one. */
  enabled: string[];
  /** The languages the page's words are ready in. */
  written: string[];
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const price = useEstimatedPrice(locale);
  const pays = useDashboard()?.subscribed;
  const onFailed = useChangeSaveFailed();
  const [shown, setShown] = useOptimistic(enabled);
  const [, startTransition] = useTransition();
  const [main] = enabled;

  function change(language: SupportedLocale, on: boolean) {
    const next = on ? [...shown, language] : shown.filter((code) => code !== language);

    startTransition(async () => {
      setShown(next);
      const { data } = await safeAsync(() => setLanguageAction({ language, on }));

      if (data?.status !== "saved") {
        onFailed();
      }
    });
  }

  const count = (language: string) =>
    asked.find((entry) => entry.language === language)?.people ?? 0;

  // Never by what's on, so a row stays under the finger that switches it.
  const listed = SUPPORTED_LOCALES.toSorted(
    (left, right) => Number(right === main) - Number(left === main) || count(right) - count(left),
  );

  function toNote(language: string): string | null {
    if (language === main) {
      return t({ description: "The language a company's page was made in.", message: "Main" });
    }

    if (enabled.includes(language) && !written.includes(language)) {
      return t("Being written");
    }

    const people = count(language);

    const asks =
      people > 0 &&
      t({
        description:
          "Beside a language in a company's settings: how many people asked for help on its page in that language.",
        message:
          "{people, plural, one {# person wrote in this language} other {# people wrote in this language}}",
        values: { people },
      });

    const costs = pays && !written.includes(language) && price(BRAND_PRICES.newPageLanguageAi);

    return [asks, costs].filter(Boolean).join(" · ") || null;
  }

  return (
    <ListGroup>
      {listed.map((language) => {
        const name = getLanguageName({ targetLanguage: language, userLanguage: locale });
        const note = toNote(language);

        return (
          <ListRow className="items-center" key={language}>
            <ListRowLeading>
              <LanguageFlag className="w-5" language={language} />
            </ListRowLeading>
            <ListRowContent>
              <ListRowTitle>{name}</ListRowTitle>
            </ListRowContent>
            {note && <ListRowTrailing className="font-sans">{note}</ListRowTrailing>}
            <Switch
              aria-label={name}
              checked={shown.includes(language)}
              disabled={language === main}
              onCheckedChange={(on) => change(language, on)}
            />
          </ListRow>
        );
      })}
    </ListGroup>
  );
}
