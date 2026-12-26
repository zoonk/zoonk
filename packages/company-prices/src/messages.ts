import { readCatalog } from "@zoonk/utils/message-catalog";

export async function companyPriceMessages(locale: string): Promise<Record<string, unknown>> {
  return readCatalog(await import(`../messages/${locale}.po`), `price messages for "${locale}"`);
}
