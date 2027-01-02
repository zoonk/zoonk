import { companyPriceMessages } from "@zoonk/company-prices/messages";
import { learnMessages } from "@zoonk/learn/messages";
import { playerMessages } from "@zoonk/player/messages";
import { readCatalog } from "@zoonk/utils/message-catalog";
import { mergeMessages } from "./i18n/merge-messages";

async function learnerWebMessages(locale: string): Promise<Record<string, unknown>> {
  return readCatalog(
    await import(`../messages/${locale}.po`),
    `learner web messages for locale "${locale}"`,
  );
}

/** What every app that shows a learner's screens says, before its own words. */
export async function learnerAppMessages(locale: string) {
  const catalogs = await Promise.all([
    playerMessages(locale),
    learnMessages(locale),
    learnerWebMessages(locale),
    companyPriceMessages(locale),
  ]);

  return mergeMessages(...catalogs);
}
