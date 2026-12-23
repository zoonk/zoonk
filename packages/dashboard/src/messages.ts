import { isJsonObject } from "@zoonk/utils/json";

type DashboardMessages = Record<string, unknown>;
type DashboardMessagesModule = { default: DashboardMessages };

function isDashboardMessagesModule(value: unknown): value is DashboardMessagesModule {
  return isJsonObject(value) && isJsonObject(value.default);
}

export async function dashboardMessages(locale: string): Promise<DashboardMessages> {
  const translations: unknown = await import(`../messages/${locale}.po`);

  if (!isDashboardMessagesModule(translations)) {
    throw new Error(`Could not load dashboard messages for locale "${locale}".`);
  }

  return translations.default;
}
