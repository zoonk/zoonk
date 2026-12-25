import { readCatalog } from "@zoonk/utils/message-catalog";

export async function brandPriceMessages(locale: string): Promise<Record<string, unknown>> {
  return readCatalog(
    await import(`../messages/${locale}.po`),
    `the price messages for locale "${locale}"`,
  );
}
