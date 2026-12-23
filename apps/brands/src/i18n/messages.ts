import "server-only";
import { companyPriceMessages } from "@zoonk/company-prices/messages";
import { isJsonObject } from "@zoonk/utils/json";

async function appMessages(locale: string): Promise<Record<string, unknown>> {
  const translations: unknown = await import(`../../messages/${locale}.po`);

  if (!isJsonObject(translations) || !isJsonObject(translations.default)) {
    throw new Error(`Could not load messages for locale "${locale}".`);
  }

  return translations.default;
}

export async function getMessages(locale: string) {
  const [prices, app] = await Promise.all([companyPriceMessages(locale), appMessages(locale)]);
  return { ...prices, ...app };
}
