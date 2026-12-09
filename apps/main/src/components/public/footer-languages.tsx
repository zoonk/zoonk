"use client";

import { getPathname, usePathname } from "@/i18n/navigation";
import { rememberLocale } from "@/i18n/remember-locale";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { cn } from "@zoonk/ui/lib/utils";
import { LOCALE_LABELS, SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { CheckIcon, ChevronDownIcon, GlobeIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { Suspense } from "react";
import { FOOTER_LINK_CLASS } from "./landing-styles";

const MIDDLE_BUTTON = 1;
const LANGUAGES_MENU_ID = "languages-menu";

/**
 * A sheet from the bottom on a phone; from `sm` a panel over the word where anchoring works, and
 * the browser's own centered popover where it doesn't.
 */
const LANGUAGES_MENU_CLASS = cn(
  "bg-popover text-popover-foreground m-0 overflow-y-auto overscroll-contain border p-2 shadow-lg",
  "inset-x-0 top-auto bottom-0 max-h-[85dvh] w-full max-w-none rounded-t-2xl border-x-0 border-b-0 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop:bg-black/40",
  "sm:inset-0 sm:m-auto sm:h-fit sm:w-60 sm:rounded-xl sm:border sm:pb-2 sm:backdrop:bg-transparent",
  "supports-[anchor-name:--a]:sm:inset-auto supports-[anchor-name:--a]:sm:bottom-[calc(anchor(top)+0.5rem)] supports-[anchor-name:--a]:sm:left-[anchor(left)] supports-[anchor-name:--a]:sm:m-0 supports-[anchor-name:--a]:sm:[position-anchor:--languages-word]",
);

/**
 * A pick saves the choice (`rememberLocale`), a middle click included. English is unprefixed, so
 * `/en/…` only leads there: a pick that can't save (without scripts) opens the saved language.
 * The links are in the HTML, so search engines find every language's copy of the page.
 */
function LanguageLinks({ pathname }: { pathname: string }) {
  const t = useExtracted("publicFrame");
  const current = useAppLocale();

  return (
    <>
      <button
        className={cn(
          FOOTER_LINK_CLASS,
          "hidden gap-1.5 [anchor-name:--languages-word] supports-[selector(:popover-open)]:inline-flex",
        )}
        popoverTarget={LANGUAGES_MENU_ID}
        type="button"
      >
        <GlobeIcon aria-hidden="true" className="size-4" />
        <span className="sr-only">{`${t({ description: "[language-label] Label for choosing the app language.", message: "Language" })}: `}</span>
        {LOCALE_LABELS[current]}
        <ChevronDownIcon aria-hidden="true" className="size-3.5 opacity-70" />
      </button>

      <nav
        aria-label={t({
          description: "[language-label] Label for choosing the app language.",
          message: "Language",
        })}
        className={cn(
          LANGUAGES_MENU_CLASS,
          "not-supports-[selector(:popover-open)]:static not-supports-[selector(:popover-open)]:flex not-supports-[selector(:popover-open)]:w-auto not-supports-[selector(:popover-open)]:flex-wrap not-supports-[selector(:popover-open)]:border-0 not-supports-[selector(:popover-open)]:bg-transparent not-supports-[selector(:popover-open)]:p-0 not-supports-[selector(:popover-open)]:shadow-none",
        )}
        id={LANGUAGES_MENU_ID}
        popover="auto"
      >
        {SUPPORTED_LOCALES.map((locale) => (
          <a
            aria-current={locale === current ? "true" : undefined}
            className="hover:bg-muted focus-visible:ring-ring/50 flex min-h-11 items-center justify-between gap-3 rounded-lg px-3 text-sm outline-none focus-visible:ring-[3px] aria-current:font-medium sm:min-h-9"
            href={getPathname({ forcePrefix: true, href: pathname, locale })}
            hrefLang={locale}
            key={locale}
            lang={locale}
            onAuxClick={(event) => {
              if (event.button === MIDDLE_BUTTON) {
                rememberLocale(locale);
              }
            }}
            // oxlint-disable-next-line zoonk/held-press-control -- The link keeps native navigation, including modified clicks and opening in a new tab.
            onClick={() => rememberLocale(locale)}
          >
            {LOCALE_LABELS[locale]}
            {locale === current && <CheckIcon aria-hidden="true" className="size-4" />}
          </a>
        ))}
      </nav>
    </>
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
