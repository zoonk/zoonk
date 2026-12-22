import { isJsonObject } from "@zoonk/utils/json";

type LearnerWebMessages = Record<string, unknown>;
type LearnerWebMessagesModule = { default: LearnerWebMessages };

function isLearnerWebMessagesModule(value: unknown): value is LearnerWebMessagesModule {
  return isJsonObject(value) && isJsonObject(value.default);
}

export async function learnerWebMessages(locale: string): Promise<LearnerWebMessages> {
  const translations: unknown = await import(`../messages/${locale}.po`);

  if (!isLearnerWebMessagesModule(translations)) {
    throw new Error(`Could not load learner web messages for locale "${locale}".`);
  }

  return translations.default;
}
