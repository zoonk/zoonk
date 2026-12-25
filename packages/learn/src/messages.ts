import { readCatalog } from "@zoonk/utils/message-catalog";

export async function learnMessages(locale: string) {
  return readCatalog(await import(`../messages/${locale}.po`), `learn messages for "${locale}"`);
}
