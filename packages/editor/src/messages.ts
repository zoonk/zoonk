import { isJsonObject } from "@zoonk/utils/json";

type EditorMessages = Record<string, unknown>;
type EditorMessagesModule = { default: EditorMessages };

function isEditorMessagesModule(value: unknown): value is EditorMessagesModule {
  return isJsonObject(value) && isJsonObject(value.default);
}

export async function editorMessages(locale: string): Promise<EditorMessages> {
  const translations: unknown = await import(`../messages/${locale}.po`);

  if (!isEditorMessagesModule(translations)) {
    throw new Error(`Could not load editor messages for locale "${locale}".`);
  }

  return translations.default;
}
