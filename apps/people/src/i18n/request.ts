import { readLanguage } from "@/lib/read-address";
import { readCatalog } from "@zoonk/utils/message-catalog";
import { getRequestConfig } from "next-intl/server";

export default getRequestConfig(async () => {
  const locale = await readLanguage();

  return {
    locale,
    messages: readCatalog(
      await import(`../../messages/${locale}.po`),
      `messages for locale "${locale}"`,
    ),
    timeZone: "UTC",
  };
});
