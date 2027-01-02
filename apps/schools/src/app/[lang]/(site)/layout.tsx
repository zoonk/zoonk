import { getPublicMessages } from "@/i18n/messages";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { PublicVisitCount } from "@zoonk/usage-data/visit-count";
import { getFormattingLocale } from "@zoonk/utils/locale";
import { NextIntlClientProvider } from "next-intl";
import "@/app/public-site.css";

/** Visits are counted only here: children open the signed-in screens. */
export default async function SiteLayout({ children }: LayoutProps<"/[lang]">) {
  const locale = await getAppLocale();

  // copied-on-purpose: each site keeps its words in a catalog of its own.
  return (
    <NextIntlClientProvider
      locale={getFormattingLocale(locale)}
      messages={await getPublicMessages(locale)}
    >
      {children}
      <PublicVisitCount />
    </NextIntlClientProvider>
  );
}
