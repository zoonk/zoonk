import { getPathname } from "@zoonk/learner-web/i18n/navigation";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { NEED_PARAM, SEE_PATH, START_PATH } from "./site-paths";

export function getStartHref({ locale, need }: { locale: SupportedLocale; need?: string }): string {
  return getPathname({
    href: { pathname: START_PATH, query: need ? { [NEED_PARAM]: need } : {} },
    locale,
  });
}

/** Where the box sends its sentence: a press, which may ask a small model, and never a link. */
export function getSeeAction(locale: SupportedLocale): string {
  return getPathname({ href: SEE_PATH, locale });
}
