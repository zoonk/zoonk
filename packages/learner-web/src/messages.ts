import { readCatalog } from "@zoonk/utils/message-catalog";

export async function learnerWebMessages(locale: string): Promise<Record<string, unknown>> {
  return readCatalog(
    await import(`../messages/${locale}.po`),
    `learner web messages for locale "${locale}"`,
  );
}
