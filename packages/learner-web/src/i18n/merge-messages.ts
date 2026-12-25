import { isJsonObject } from "@zoonk/utils/json";

type Messages = Record<string, unknown>;

function addCatalog(merged: Messages, catalog: Messages): Messages {
  for (const [key, later] of Object.entries(catalog)) {
    const earlier = merged[key];

    if (isJsonObject(later)) {
      merged[key] = addCatalog(isJsonObject(earlier) ? { ...earlier } : {}, later);
      // An empty message is one extraction added but nobody translated yet, so it must not blank an earlier translation.
    } else if (later || earlier === undefined) {
      merged[key] = later;
    }
  }

  return merged;
}

/** Every request draws from what this returns, so it copies each message once and no catalog twice. */
export function mergeMessages(...catalogs: Messages[]): Messages {
  return catalogs.reduce<Messages>((merged, catalog) => addCatalog(merged, catalog), {});
}
