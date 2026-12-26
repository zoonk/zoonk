import { isJsonObject } from "@zoonk/utils/json";

type Messages = Record<string, unknown>;

/** An empty message is one extraction added but nobody translated yet, so it must not blank an earlier translation. */
function mergeMessage(earlier: unknown, later: unknown): unknown {
  if (later === undefined || later === "") {
    return earlier ?? later;
  }

  if (isJsonObject(earlier) && isJsonObject(later)) {
    return mergeTwo(earlier, later);
  }

  return later;
}

function mergeTwo(earlier: Messages, later: Messages): Messages {
  const keys = new Set([...Object.keys(earlier), ...Object.keys(later)]);
  return Object.fromEntries([...keys].map((key) => [key, mergeMessage(earlier[key], later[key])]));
}

export function mergeMessages(...catalogs: Messages[]): Messages {
  return catalogs.reduce<Messages>((merged, catalog) => mergeTwo(merged, catalog), {});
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
