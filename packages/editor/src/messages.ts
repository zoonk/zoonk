import { readCatalog } from "@zoonk/utils/message-catalog";

export async function editorMessages(locale: string): Promise<Record<string, unknown>> {
  return readCatalog(
    await import(`../messages/${locale}.po`),
    `editor messages for locale "${locale}"`,
  );
}
