import { getPublicMessages } from "@/i18n/messages";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { PublicVisitCount } from "@zoonk/usage-data/visit-count";
import { getFormattingLocale } from "@zoonk/utils/locale";
import { NextIntlClientProvider } from "next-intl";
import "@/app/public-site.css";

export default async function SiteLayout({ children }: LayoutProps<"/[lang]">) {
  const locale = await getAppLocale();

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
