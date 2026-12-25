import { readCatalog } from "@zoonk/utils/message-catalog";

export async function learnMessages(locale: string): Promise<Record<string, unknown>> {
  return readCatalog(
    await import(`../messages/${locale}.po`),
    `learn messages for locale "${locale}"`,
  );
}
