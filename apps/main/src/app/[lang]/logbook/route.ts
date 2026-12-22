import { permanentRedirect } from "@/i18n/navigation";
import { getSupportedLocaleFromLanguage } from "@zoonk/utils/locale";

/** The weekly summary's old address: Today's week opens it now. */
export async function GET(_request: Request, { params }: RouteContext<"/[lang]/logbook">) {
  const { lang } = await params;
  permanentRedirect({ href: "/today", locale: getSupportedLocaleFromLanguage(lang) });
}
