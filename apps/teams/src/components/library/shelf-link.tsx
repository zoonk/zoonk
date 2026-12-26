"use client";

import { type ShelfLanguage } from "@/components/shelves";
import { getCompanyPath } from "@/lib/company-paths";
import { getLanguagePath } from "@/lib/library-paths";
import { LearnLink } from "@zoonk/learn/learn-link";
import { LanguageFlag } from "@zoonk/ui/components/language-flag";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { SHELF_NAME_CLASS, SHELF_TILE_CLASS } from "./shelf-tile";

export function LanguageTile({
  company,
  language: { language, name },
  onPick,
}: {
  company: string;
  language: ShelfLanguage;
  /** On the page that shows a language itself. */
  onPick?: (language: SupportedLocale) => void;
}) {
  const tile = (
    <>
      <span className={SHELF_NAME_CLASS}>{name}</span>
      <LanguageFlag language={language} />
    </>
  );

  return onPick ? (
    <button className={SHELF_TILE_CLASS} onClick={() => onPick(language)} type="button">
      {tile}
    </button>
  ) : (
    <LearnLink
      className={SHELF_TILE_CLASS}
      href={getCompanyPath(company, getLanguagePath(language))}
    >
      {tile}
    </LearnLink>
  );
}
