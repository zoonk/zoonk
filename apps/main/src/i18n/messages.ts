import "server-only";
import { learnMessages, learnSiteMessages } from "@zoonk/learn/messages";
import { playerMessages } from "@zoonk/player/messages";
import { isJsonObject } from "@zoonk/utils/json";
import { mergeMessages } from "./merge-messages";

type Messages = Record<string, unknown>;

async function appMessages(locale: string): Promise<Messages> {
  const translations: unknown = await import(`../../messages/${locale}.po`);

  if (!isJsonObject(translations) || !isJsonObject(translations.default)) {
    throw new Error(`Could not load app messages for locale "${locale}".`);
  }

  return translations.default;
}

async function loadAllMessages(locale: string): Promise<Messages> {
  const [player, learn, app] = await Promise.all([
    playerMessages(locale),
    learnMessages(locale),
    appMessages(locale),
  ]);

  return mergeMessages(player, learn, app);
}

/** Marketing pages translate only on the server, so every page's HTML would carry these strings for nothing. */
const SERVER_ONLY_NAMESPACE = "marketing";

async function loadSiteMessages(locale: string): Promise<Messages> {
  const [site, app] = await Promise.all([learnSiteMessages(locale), appMessages(locale)]);
  const { [SERVER_ONLY_NAMESPACE]: _serverOnly, ...client } = app;
  return mergeMessages(site, client);
}

/**
 * A production build's catalogs never change, so each locale is merged once per server. In
 * development they change whenever `eloqnt extract` or a translation run rewrites them, so each
 * render merges them again.
 */
const merged = new Map<string, Promise<Messages>>();

function mergeOnce(key: string, load: () => Promise<Messages>): Promise<Messages> {
  if (process.env.NODE_ENV !== "production") {
    return load();
  }

  const cached = merged.get(key);

  if (cached) {
    return cached;
  }

  const loading = load();
  merged.set(key, loading);
  loading.catch(() => merged.delete(key));
  return loading;
}

export function getAllMessages(locale: string): Promise<Messages> {
  return mergeOnce(`all:${locale}`, () => loadAllMessages(locale));
}

export function getSiteMessages(locale: string): Promise<Messages> {
  return mergeOnce(`site:${locale}`, () => loadSiteMessages(locale));
}
