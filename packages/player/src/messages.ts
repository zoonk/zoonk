import { readCatalog } from "@zoonk/utils/message-catalog";

/** Client modules needing a static catalog must import `@zoonk/player/messages/<locale>.po`. */
export async function playerMessages(locale: string): Promise<Record<string, unknown>> {
  return readCatalog(
    await import(`../messages/${locale}.po`),
    `player messages for locale "${locale}"`,
  );
}
