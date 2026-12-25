import { getPathname } from "@/i18n/navigation";
import { createSiteAddresses } from "@zoonk/page-markdown/site";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { BRANDS_URL } from "@zoonk/utils/url";

/** Every page but the guide, which is in English alone. */
export const { getAlternates, listPages } = createSiteAddresses({
  getUrl: (page) => new URL(getPathname(page), BRANDS_URL).toString(),
  locales: SUPPORTED_LOCALES,
  paths: ["/", "/pricing", "/terms"],
});
