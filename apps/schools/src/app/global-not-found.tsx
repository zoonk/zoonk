import { NotFoundPage } from "@/components/site/not-found-page";
import { getNotFoundMetadata } from "@zoonk/learner-web/components/errors/not-found-page";
import { getNotFoundLocale } from "@zoonk/learner-web/i18n/locale";
import { routing } from "@zoonk/learner-web/i18n/routing";
import { NotFoundDocument } from "@zoonk/ui/components/not-found-document";
import { NextIntlClientProvider } from "next-intl";
import "./base.css";
import "./public-site.css";

export function generateMetadata() {
  return getNotFoundMetadata(routing.defaultLocale);
}

async function LocalizedNotFound() {
  const locale = await getNotFoundLocale();

  return (
    <NextIntlClientProvider messages={{}}>
      <div className="contents" lang={locale}>
        <NotFoundPage />
      </div>
    </NextIntlClientProvider>
  );
}

export default function GlobalNotFound() {
  return (
    <NotFoundDocument lang={routing.defaultLocale}>
      <LocalizedNotFound />
    </NotFoundDocument>
  );
}
