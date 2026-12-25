import { readCatalog } from "@zoonk/utils/message-catalog";

export async function editorMessages(locale: string) {
  return readCatalog(await import(`../messages/${locale}.po`), `editor messages for "${locale}"`);
}
