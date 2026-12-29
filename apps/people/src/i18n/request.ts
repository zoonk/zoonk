import { readThisAddress } from "@/lib/read-address";
import { DEFAULT_LOCALE, getSupportedLocaleFromLanguage } from "@zoonk/utils/locale";
import { readCatalog } from "@zoonk/utils/message-catalog";
import { getRequestConfig } from "next-intl/server";

/** The few words around someone's page are in the language they use Zoonk in, as their own words are. */
export default getRequestConfig(async () => {
  const found = await readThisAddress();

  const locale = getSupportedLocaleFromLanguage(
    found?.status === "here" ? found.person.language : DEFAULT_LOCALE,
  );

  return {
    locale,
    messages: readCatalog(
      await import(`../../messages/${locale}.po`),
      `messages for locale "${locale}"`,
    ),
    timeZone: "UTC",
  };
});
