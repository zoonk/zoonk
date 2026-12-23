import { getPublicMessages } from "@/i18n/messages";
import { Analytics } from "@vercel/analytics/next";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { getFormattingLocale } from "@zoonk/utils/locale";
import { NextIntlClientProvider } from "next-intl";
import "@/app/public-site.css";

/** Visits are counted only here: children open the signed-in screens. */
export default async function SiteLayout({ children }: LayoutProps<"/[lang]">) {
  const locale = await getAppLocale();

  return (
    <NextIntlClientProvider
      locale={getFormattingLocale(locale)}
      messages={await getPublicMessages(locale)}
    >
      {children}
      <Analytics debug={false} />
    </NextIntlClientProvider>
  );
}
