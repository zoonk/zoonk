"use client";

import { useChange } from "@/components/use-change";
import { pickLanguageAction } from "@/lib/actions/company-actions";
import { type MyCompany } from "@zoonk/core/teams/company/my-companies";
import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { getPathname, usePathname } from "@zoonk/learner-web/i18n/navigation";
import { rememberLocale } from "@zoonk/learner-web/i18n/remember-locale";
import { Drawer, DrawerContent, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";
import { LOCALE_LABELS, SUPPORTED_LOCALES, type SupportedLocale } from "@zoonk/utils/locale";
import { CheckIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useEffect, useEffectEvent } from "react";

/** The same page in another language, which is also the one every other page here opens in from now on. */
function useOpenIn() {
  const pathname = usePathname();

  // The address names the language, so it opens right even when the save fails.
  return async (locale: SupportedLocale) => {
    await rememberLocale(locale);
    const href = `${pathname}${globalThis.location.search}`;
    globalThis.location.replace(getPathname({ forcePrefix: true, href, locale }));
  };
}

/**
 * Stands in for a page that would open in another language than the lessons in it: it opens again in the one this
 * person reads, once on each device.
 */
export function OpenInTheirs({ language }: { language: SupportedLocale }) {
  const openIn = useOpenIn();
  const open = useEffectEvent(() => void openIn(language));

  useEffect(() => {
    open();
  }, []);

  return null;
}

function Languages({ company }: { company: MyCompany }) {
  const current = useAppLocale();
  const openIn = useOpenIn();
  const { change, pending } = useChange();

  return (
    <ListGroup>
      {SUPPORTED_LOCALES.map((locale) => (
        <ListRowButton
          aria-current={locale === current ? "true" : undefined}
          chevron={false}
          disabled={pending}
          key={locale}
          lang={locale}
          onClick={() =>
            change(() => pickLanguageAction(company.address, { language: locale }), {
              onReady: () => void openIn(locale),
            })
          }
        >
          <ListRowContent>
            <ListRowTitle>{LOCALE_LABELS[locale]}</ListRowTitle>
          </ListRowContent>
          {locale === current && (
            <ListRowTrailing>
              <CheckIcon aria-hidden="true" className="text-foreground size-4" />
            </ListRowTrailing>
          )}
        </ListRowButton>
      ))}
    </ListGroup>
  );
}

/** What they read here: the app and the lessons they begin, always the same one. */
export function LanguageSheet({ company, onClose }: { company: MyCompany; onClose: () => void }) {
  const t = useExtracted();

  return (
    <Drawer onOpenChange={(open) => !open && onClose()} open>
      <DrawerPopup>
        <SheetHeader>
          <DrawerTitle>
            {t({
              description: "[language-label] What language somebody reads the app in.",
              message: "Language",
            })}
          </DrawerTitle>
        </SheetHeader>
        <DrawerContent>
          <Languages company={company} />
        </DrawerContent>
      </DrawerPopup>
    </Drawer>
  );
}
