"use client";

import { PageTab, PageTabs } from "@zoonk/learn/_components/page-tabs";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { getLanguageName } from "@zoonk/utils/languages";
import { useExtracted } from "next-intl";

/** Which language's words are being edited, once a page has more than one. */
export function PageLanguages({
  current,
  pages,
}: {
  current: string;
  /** Where each language's words are changed, the main one first. */
  pages: { href: string; language: string }[];
}) {
  const t = useExtracted();
  const locale = useAppLocale();

  if (pages.length < 2) {
    return null;
  }

  return (
    <PageTabs
      label={t({
        description:
          "[language-label] Label for choosing which language of a company's page to edit.",
        message: "Language",
      })}
    >
      {pages.map(({ href, language }) => (
        <PageTab current={language === current} href={href} key={language}>
          {getLanguageName({ targetLanguage: language, userLanguage: locale })}
        </PageTab>
      ))}
    </PageTabs>
  );
}
