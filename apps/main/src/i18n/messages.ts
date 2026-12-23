import "server-only";
import { companyPriceMessages } from "@zoonk/company-prices/messages";
import { learnMessages } from "@zoonk/learn/messages";
import { mergeMessages } from "@zoonk/learner-web/i18n/merge-messages";
import { learnerWebMessages } from "@zoonk/learner-web/messages";
import { playerMessages } from "@zoonk/player/messages";
import { isJsonObject } from "@zoonk/utils/json";

type Messages = Record<string, unknown>;

async function appMessages(locale: string): Promise<Messages> {
  const translations: unknown = await import(`../../messages/${locale}.po`);

  if (!isJsonObject(translations) || !isJsonObject(translations.default)) {
    throw new Error(`Could not load app messages for locale "${locale}".`);
  }

  return translations.default;
}

async function loadAllMessages(locale: string): Promise<Messages> {
  const [player, learn, learnerWeb, prices, app] = await Promise.all([
    playerMessages(locale),
    learnMessages(locale),
    learnerWebMessages(locale),
    companyPriceMessages(locale),
    appMessages(locale),
  ]);

  return mergeMessages(player, learn, learnerWeb, prices, app);
}

const CLIENT_NAMESPACES = {
  approve: ["approve", "passkeys"],
  goal: ["publicGoal", "goalField", "homePlay"],
  join: ["join"],
  marketing: ["publicGoal", "goalField", "homePlay", "mindMapMaker", "askBox"],
  notFound: ["publicFrame"],
  pricing: ["pricing", "publicGoal", "goalField"],
  shell: ["shell", "publicFrame", "feedback"],
  unsubscribe: ["unsubscribe"],
} as const;

export type ClientMessageScope = keyof typeof CLIENT_NAMESPACES;

async function loadClientMessages(locale: string, scope: ClientMessageScope): Promise<Messages> {
  const messages = await getAllMessages(locale);
  const namespaces = CLIENT_NAMESPACES[scope];
  return Object.fromEntries(namespaces.map((namespace) => [namespace, messages[namespace]]));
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
  // oxlint-disable-next-line zoonk/no-silent-catch -- Only drops the failed load so the next render tries again; the caller awaits the same promise and gets the failure.
  loading.catch(() => merged.delete(key));
  return loading;
}

export function getAllMessages(locale: string): Promise<Messages> {
  return mergeOnce(`all:${locale}`, () => loadAllMessages(locale));
}

export function getClientMessages(locale: string, scope: ClientMessageScope): Promise<Messages> {
  return mergeOnce(`${scope}:${locale}`, () => loadClientMessages(locale, scope));
}
