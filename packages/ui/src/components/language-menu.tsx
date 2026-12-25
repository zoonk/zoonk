"use client";

import { cn } from "@zoonk/ui/lib/utils";
import { LOCALE_LABELS, SUPPORTED_LOCALES, type SupportedLocale } from "@zoonk/utils/locale";
import { CheckIcon, ChevronDownIcon, GlobeIcon } from "lucide-react";
import { useState } from "react";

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
  "supports-[anchor-name:--a]:sm:inset-auto supports-[anchor-name:--a]:sm:bottom-[calc(anchor(top)+0.5rem)] supports-[anchor-name:--a]:sm:left-[anchor(left)] supports-[anchor-name:--a]:sm:m-0 supports-[anchor-name:--a]:sm:[position-anchor:--languages-word] supports-[anchor-name:--a]:sm:[position-try-fallbacks:flip-inline]",
);

/**
 * A footer's languages, each by its own name. Even before hydration the links open the right
 * translation. `onPick` saves a pick, which finishes before the page it leads to opens.
 */
export function LanguageMenu({
  current,
  getPathname,
  label,
  onPick,
  pathname,
}: {
  current: SupportedLocale;
  /** The app's own, from next-intl. */
  getPathname: (page: { forcePrefix: true; href: string; locale: SupportedLocale }) => string;
  label: string;
  onPick?: (locale: SupportedLocale) => Promise<void>;
  /** The page that's open, without its language. */
  pathname: string;
}) {
  const [saving, setSaving] = useState(false);

  return (
    <>
      <button
        className="hidden items-center gap-1.5 [anchor-name:--languages-word] supports-[selector(:popover-open)]:inline-flex"
        popoverTarget={LANGUAGES_MENU_ID}
        type="button"
      >
        <GlobeIcon aria-hidden="true" className="size-4" />
        <span className="sr-only">{`${label}: `}</span>
        {LOCALE_LABELS[current]}
        <ChevronDownIcon aria-hidden="true" className="size-3.5 opacity-70" />
      </button>

      <nav
        aria-label={label}
        className={cn(
          LANGUAGES_MENU_CLASS,
          "not-supports-[selector(:popover-open)]:static not-supports-[selector(:popover-open)]:flex not-supports-[selector(:popover-open)]:w-auto not-supports-[selector(:popover-open)]:flex-wrap not-supports-[selector(:popover-open)]:border-0 not-supports-[selector(:popover-open)]:bg-transparent not-supports-[selector(:popover-open)]:p-0 not-supports-[selector(:popover-open)]:shadow-none",
        )}
        aria-busy={saving}
        id={LANGUAGES_MENU_ID}
        inert={saving}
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
                void onPick?.(locale);
              }
            }}
            // oxlint-disable-next-line zoonk/held-press-control -- Keep real links for modified clicks and for readers without scripts.
            onClick={(event) => {
              if (!onPick) {
                return;
              }

              if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) {
                void onPick(locale);
                return;
              }

              // WebKit can cancel even a keepalive request as the document unloads.
              event.preventDefault();
              const { href: address } = event.currentTarget;
              setSaving(true);

              void onPick(locale).then(() => {
                setSaving(false);
                globalThis.location.assign(address);
              });
            }}
          >
            {LOCALE_LABELS[locale]}
            {locale === current && <CheckIcon aria-hidden="true" className="size-4" />}
          </a>
        ))}
      </nav>
    </>
  );
}
