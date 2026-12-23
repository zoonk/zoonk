import { type SupportedLocale } from "@zoonk/utils/locale";
import { getPathname } from "../../i18n/navigation";

export type AppHref = Parameters<typeof getPathname>[0]["href"];

type LoginTarget = { locale: SupportedLocale; next?: AppHref };

/** The login page, coming back to `next` in the same language; for `redirect`. */
export function loginHref({ locale, next }: LoginTarget) {
  if (!next) {
    return { pathname: "/login" };
  }

  return { pathname: "/login", query: { next: getPathname({ href: next, locale }) } };
}

/** `/login` redirects to the auth app, so links to it are plain anchors whose href carries the locale. */
export function getLoginPath(target: LoginTarget): string {
  return getPathname({ href: loginHref(target), locale: target.locale });
}
