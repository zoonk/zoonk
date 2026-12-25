import { isJsonObject } from "./json";

/** The catalog a `.po` file's module holds. Throws, naming `what`, when it holds none. */
export function readCatalog(translations: unknown, what: string): Record<string, unknown> {
  if (!isJsonObject(translations) || !isJsonObject(translations.default)) {
    throw new Error(`Could not load ${what}.`);
  }

  return translations.default;
}
