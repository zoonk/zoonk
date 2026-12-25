import { isJsonObject } from "./json";

/** The words in a `.po` file somebody imported. `name` says which ones didn't load. */
export function readCatalog(file: unknown, name: string): Record<string, unknown> {
  if (!isJsonObject(file) || !isJsonObject(file.default)) {
    throw new Error(`Could not load ${name}.`);
  }

  return file.default;
}
