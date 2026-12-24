import { isJsonObject } from "@zoonk/utils/json";

type Messages = Record<string, unknown>;

/**
 * Adds a catalog's messages to `merged`, which this file made. An empty message is one extraction added
 * but nobody translated yet, so it must not blank an earlier translation.
 */
function addMessages(merged: Messages, catalog: Messages): Messages {
  for (const [key, message] of Object.entries(catalog)) {
    const earlier = merged[key];

    if (isJsonObject(message)) {
      merged[key] = addMessages(isJsonObject(earlier) ? earlier : {}, message);
    } else if (earlier === undefined || (message !== undefined && message !== "")) {
      merged[key] = message;
    }
  }

  return merged;
}

/** Every language's catalogs merge when a server starts, so they go into one object, never a copy per catalog. */
export function mergeMessages(...catalogs: Messages[]): Messages {
  const merged: Messages = {};
  catalogs.forEach((catalog) => addMessages(merged, catalog));
  return merged;
}
