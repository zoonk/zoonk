"use client";

import { setLanguagesAction } from "@/lib/dashboard/settings-actions";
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

/** The languages a company's page is offered in. The one it was made in always stays. */
export function LanguageSwitches({
  enabled,
  written,
}: {
  /** The first is the main one. */
  enabled: string[];
  /** The languages the page's words are ready in. */
  written: string[];
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const onFailed = useChangeSaveFailed();
  const [shown, setShown] = useOptimistic(enabled);
  const [, startTransition] = useTransition();
  const [main] = enabled;

  function change(language: SupportedLocale, on: boolean) {
    const next = on ? [...shown, language] : shown.filter((code) => code !== language);

    startTransition(async () => {
      setShown(next);
      const { data } = await safeAsync(() => setLanguagesAction(next));

      if (data?.status !== "saved") {
        onFailed();
      }
    });
  }

  function toNote(language: string): string | null {
    if (language === main) {
      return t({ description: "The language a company's page was made in.", message: "Main" });
    }

    return enabled.includes(language) && !written.includes(language) ? t("Being written") : null;
  }

  return (
    <ListGroup>
      {SUPPORTED_LOCALES.map((language) => {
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
