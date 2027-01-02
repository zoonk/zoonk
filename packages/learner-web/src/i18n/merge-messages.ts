import { isJsonObject } from "@zoonk/utils/json";

type Messages = Record<string, unknown>;

const BREAKS_AT_HYPHEN = /(?<=\be)-(?=mail|posta)/giu;
/** Draws nothing, and keeps the line from ending beside it. */
const WORD_JOINER = "\u2060";

/** A browser ends a line at any hyphen, and no style stops it: "e-" on one line and "mail" on the next. */
function keepWhole(message: unknown): unknown {
  if (Array.isArray(message)) {
    return message.map((part) => keepWhole(part));
  }

  // The forms of a plural.
  if (isJsonObject(message)) {
    return Object.fromEntries(
      Object.entries(message).map(([form, words]) => [form, keepWhole(words)]),
    );
  }

  return typeof message === "string"
    ? message.replaceAll(BREAKS_AT_HYPHEN, `-${WORD_JOINER}`)
    : message;
}

function addCatalog(merged: Messages, catalog: Messages): Messages {
  for (const [key, later] of Object.entries(catalog)) {
    const earlier = merged[key];

    if (isJsonObject(later)) {
      merged[key] = addCatalog(isJsonObject(earlier) ? { ...earlier } : {}, later);
      // An empty message is one extraction added but nobody translated yet, so it must not blank an earlier translation.
    } else if (later || earlier === undefined) {
      merged[key] = keepWhole(later);
    }
  }

  return merged;
}

/** Every request draws from what this returns, so it copies each message once and no catalog twice. */
export function mergeMessages(...catalogs: Messages[]): Messages {
  return catalogs.reduce<Messages>((merged, catalog) => addCatalog(merged, catalog), {});
}

/**
 * A production build's catalogs never change, so each locale is merged once per server. In
 * development they change whenever `eloqnt extract` or a translation run rewrites them, so each
 * render merges them again.
 */
export function createMessageCache() {
  const merged = new Map<string, Promise<Messages>>();

  return function mergeOnce(key: string, load: () => Promise<Messages>): Promise<Messages> {
    if (process.env.NODE_ENV !== "production") {
      return load();
    }

    const cached = merged.get(key);

    if (cached) {
      return cached;
    }

    const loading = load();
    merged.set(key, loading);
    // oxlint-disable-next-line zoonk/no-silent-catch -- Only drops the failed load so the next render tries again; the caller awaits the same promise and gets the failure.
    loading.catch(() => merged.delete(key));
    return loading;
  };
}
