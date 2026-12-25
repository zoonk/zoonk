import "server-only";
import { brandPriceMessages } from "@zoonk/brand-prices/messages";
import { readCatalog } from "@zoonk/utils/message-catalog";

async function appMessages(locale: string): Promise<Record<string, unknown>> {
  return readCatalog(
    await import(`../../messages/${locale}.po`),
    `messages for locale "${locale}"`,
  );
}

export async function getMessages(locale: string) {
  const [prices, app] = await Promise.all([brandPriceMessages(locale), appMessages(locale)]);
  return { ...prices, ...app };
}
