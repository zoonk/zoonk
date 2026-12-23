import { getPathname } from "@zoonk/learner-web/i18n/navigation";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { NEED_PARAM, START_PATH } from "./site-paths";

export function getStartHref({ locale, need }: { locale: SupportedLocale; need?: string }): string {
  return getPathname({
    href: { pathname: START_PATH, query: need ? { [NEED_PARAM]: need } : {} },
    locale,
  });
}
