import "server-only";
import { companyPriceMessages } from "@zoonk/company-prices/messages";
import { readCatalog } from "@zoonk/utils/message-catalog";

async function brandMessages(locale: string) {
  return readCatalog(
    await import(`../../messages/${locale}.po`),
    `brand messages for locale "${locale}"`,
  );
}

export async function getMessages(locale: string) {
  const [prices, app] = await Promise.all([companyPriceMessages(locale), brandMessages(locale)]);
  return { ...prices, ...app };
}
