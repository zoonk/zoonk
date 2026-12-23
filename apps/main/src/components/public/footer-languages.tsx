"use client";

import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { getPathname, usePathname } from "@zoonk/learner-web/i18n/navigation";
import { rememberLocale } from "@zoonk/learner-web/i18n/remember-locale";
import { LanguageMenu } from "@zoonk/ui/components/language-menu";
import { LOCALE_LABELS, SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { useExtracted } from "next-intl";
import { Suspense } from "react";

function LanguageLinks({ pathname }: { pathname: string }) {
  const t = useExtracted("publicFrame");

  return (
    <LanguageMenu
      choices={SUPPORTED_LOCALES.map((locale) => ({
        href: getPathname({ forcePrefix: true, href: pathname, locale }),
        label: LOCALE_LABELS[locale],
        locale,
      }))}
      current={useAppLocale()}
      label={t({
        description: "[language-label] Label for choosing the app language.",
        message: "Language",
      })}
      onPick={rememberLocale}
    />
  );
}

function CurrentPageLanguageLinks() {
  return <LanguageLinks pathname={usePathname()} />;
}

/** With `pathname` the links are in the HTML, so a tap before scripts load opens the same page. */
export function FooterLanguages({ pathname }: { pathname?: string }) {
  if (pathname) {
    return <LanguageLinks pathname={pathname} />;
  }

  return (
    <Suspense fallback={<LanguageLinks pathname="/" />}>
      <CurrentPageLanguageLinks />
    </Suspense>
  );
}
