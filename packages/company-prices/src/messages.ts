import { isJsonObject } from "@zoonk/utils/json";

type CompanyPriceMessages = Record<string, unknown>;

export async function companyPriceMessages(locale: string): Promise<CompanyPriceMessages> {
  const translations: unknown = await import(`../messages/${locale}.po`);

  if (!isJsonObject(translations) || !isJsonObject(translations.default)) {
    throw new Error(`Could not load the price messages for locale "${locale}".`);
  }

  return translations.default;
}
