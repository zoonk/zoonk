import { getPathname } from "@zoonk/learner-web/i18n/navigation";
import { type SupportedLocale } from "@zoonk/utils/locale";

/** Where a visitor sees what their team would get, before any account. */
export const START_PATH = "/start";

/** What they said their team needs. */
export const NEED_PARAM = "need";

export function getStartHref({ locale, need }: { locale: SupportedLocale; need?: string }): string {
  return getPathname({
    href: { pathname: START_PATH, query: need ? { [NEED_PARAM]: need } : {} },
    locale,
  });
}
